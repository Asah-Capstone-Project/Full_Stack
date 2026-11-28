import { ApiError, uuid, today, addDays, transaction } from './core.js';
import { validateForecast } from './validation.js';
import { fallbackExplanation } from './ai.js';

export class PredictionsService {
  constructor(db, config, ai) { this.db = db; this.config = config; this.ai = ai; }
  async recover() {
    await this.db.query("UPDATE prediction_runs SET status='failed',error_code='PROCESSING_TIMEOUT',completed_at=now() WHERE status='processing' AND created_at < now()-interval '120 seconds'");
  }
  async get(id) {
    const run = (await this.db.query('SELECT * FROM prediction_runs WHERE id=$1', [id])).rows[0];
    if (!run) throw new ApiError('NOT_FOUND', 404);
    return (await this.withItems([run]))[0];
  }
  async withItems(runs) {
    if (!runs.length) return [];
    const rows = (await this.db.query('SELECT * FROM prediction_items WHERE prediction_run_id=ANY($1::uuid[]) ORDER BY product_name_snapshot', [runs.map((r) => r.id)])).rows;
    return runs.map((r) => ({
      id: r.id, status: r.status, target_date: r.target_date, history_start_date: r.history_start_date, history_end_date: r.history_end_date,
      model_version: r.model_version, recommendation_rule_version: r.recommendation_rule_version,
      explanation: r.explanation === null || r.explanation === undefined ? null : { text: r.explanation, source: r.explanation_source, error_code: r.explanation_error_code },
      error_code: r.error_code,
      items: rows.filter((i) => i.prediction_run_id === r.id).map((i) => ({ product_id: i.product_id, product_name: i.product_name_snapshot,
        unit_label: r.input_snapshot.products?.find((p) => p.product_id === i.product_id)?.unit_label ?? 'pcs',
        predicted_demand: i.predicted_demand, recommended_quantity: i.recommended_quantity, predicted_lower: i.predicted_lower, predicted_upper: i.predicted_upper })),
      created_at: r.created_at, completed_at: r.completed_at,
    }));
  }
  async list(f) {
    await this.recover();
    const parts = [], values = [];
    for (const [k, op, col] of [['status', '=', 'status'], ['date_from', '>=', 'target_date'], ['date_to', '<=', 'target_date']]) if (f[k]) { values.push(f[k]); parts.push(`${col}${op}$${values.length}`); }
    const where = parts.length ? `WHERE ${parts.join(' AND ')}` : '';
    const total = Number((await this.db.query(`SELECT count(*) AS n FROM prediction_runs ${where}`, values)).rows[0].n);
    const runs = (await this.db.query(`SELECT * FROM prediction_runs ${where} ORDER BY created_at DESC,id DESC LIMIT $${values.length + 1} OFFSET $${values.length + 2}`, [...values, f.limit, (f.page - 1) * f.limit])).rows;
    return { data: await this.withItems(runs), meta: { page: f.page, limit: f.limit, total } };
  }
  async replay(key, userId) {
    const run = (await this.db.query('SELECT id,status,requested_by FROM prediction_runs WHERE request_key=$1', [key])).rows[0];
    if (!run) return null;
    if (run.requested_by !== userId) throw new ApiError('NOT_FOUND', 404);
    if (run.status === 'processing') throw new ApiError('PREDICTION_IN_PROGRESS', 409, [], { prediction_run_id: run.id });
    return { data: await this.get(run.id), status: 200 };
  }
  async create(userId, requestKey, requestId) {
    const deadline = Date.now() + this.config.ai.totalTimeout;
    const key = requestKey || uuid();
    await this.recover();
    const replay = await this.replay(key, userId); if (replay) return replay;
    const end = today(this.config.timezone), target = addDays(end, 1), start = addDays(target, -this.config.historyDays);
    // One transaction gives a consistent products/history snapshot before contacting AE.
    const payload = await transaction(this.db, async (c) => {
      await c.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');
      const products = (await c.query('SELECT id AS product_id,name,unit_label FROM products WHERE is_active=true ORDER BY name')).rows;
      if (!products.length) throw new ApiError('NO_ACTIVE_PRODUCTS', 400);
      const history = (await c.query(`SELECT product_id,sale_date,quantity_sold,quantity_produced,waste_quantity,total_amount
        FROM daily_sales WHERE data_origin='actual' AND product_id=ANY($1::uuid[]) AND sale_date BETWEEN $2 AND $3 ORDER BY sale_date,product_id`, [products.map((p) => p.product_id), start, end])).rows;
      const insufficient = products.map((p) => ({ product_id: p.product_id, product_name: p.name, recorded_days: history.filter((h) => h.product_id === p.product_id).length, required_days: this.config.minHistoryDays })).filter((p) => p.recorded_days < p.required_days);
      if (insufficient.length) throw new ApiError('INSUFFICIENT_HISTORY', 400, insufficient);
      return { contract_version: '1', target_date: target, timezone: this.config.timezone, products, history_window: { start_date: start, end_date: end, missing_dates: 'omitted' }, history };
    });
    let id;
    try {
      id = (await this.db.query(`INSERT INTO prediction_runs(requested_by,request_key,target_date,history_start_date,history_end_date,input_snapshot)
        VALUES($1,$2,$3,$4,$5,$6) RETURNING id`, [userId, key, target, start, end, JSON.stringify(payload)])).rows[0].id;
    } catch (e) {
      if (e.code !== '23505') throw e;
      const repeat = await this.replay(key, userId); if (repeat) return repeat;
      const run = (await this.db.query("SELECT id FROM prediction_runs WHERE target_date=$1 AND status='processing'", [target])).rows[0];
      throw new ApiError('PREDICTION_IN_PROGRESS', 409, [], { prediction_run_id: run?.id ?? null });
    }
    try {
      const forecast = validateForecast(await this.ai.post('/v1/forecast', payload, { deadline, requestId }), payload);
      const byId = new Map(payload.products.map((p) => [p.product_id, p]));
      const explanationPayload = {
        contract_version: '1', language: 'id', max_words: 90, target_date: target,
        items: forecast.items.map((i) => ({ product_name: byId.get(i.product_id).name, unit_label: byId.get(i.product_id).unit_label, predicted_demand: i.predicted_demand, recommended_quantity: i.recommended_quantity })),
        context: { history_start_date: start, history_end_date: end, recent_7_days: payload.products.map((p) => {
          const rows = payload.history.filter((h) => h.product_id === p.product_id && h.sale_date >= addDays(target, -7));
          const known = rows.filter((r) => r.quantity_produced !== null && r.waste_quantity !== null);
          return {
            product_name: p.name, recorded_days: rows.length, production_recorded_days: known.length,
            avg_sold: rows.length ? rows.reduce((n, r) => n + r.quantity_sold, 0) / rows.length : null,
            avg_waste: rows.length && known.length === rows.length ? known.reduce((n, r) => n + r.waste_quantity, 0) / known.length : null,
          };
        }) },
      };
      let explanation, explanationSource = 'ai', explanationError = null;
      try {
        const result = await this.ai.post('/v1/explanations', explanationPayload, { deadline, requestId, explanation: true });
        if (typeof result?.explanation !== 'string' || !result.explanation.trim() || result.explanation.length > 1500) throw new ApiError('EXPLANATION_BAD_RESPONSE', 502);
        explanation = result.explanation.trim();
      } catch (e) {
        explanation = fallbackExplanation(payload, forecast.items); explanationSource = 'fallback';
        explanationError = e.code?.startsWith('EXPLANATION_') ? e.code : 'EXPLANATION_UNAVAILABLE';
      }
      await transaction(this.db, async (c) => {
        const current = (await c.query('SELECT status FROM prediction_runs WHERE id=$1 FOR UPDATE', [id])).rows[0];
        if (current.status !== 'processing') throw new ApiError('AI_TIMEOUT', 504);
        for (const item of forecast.items) await c.query(`INSERT INTO prediction_items(prediction_run_id,product_id,product_name_snapshot,predicted_demand,recommended_quantity,predicted_lower,predicted_upper)
          VALUES($1,$2,$3,$4,$5,$6,$7)`, [id, item.product_id, byId.get(item.product_id).name, item.predicted_demand, item.recommended_quantity, item.predicted_lower ?? null, item.predicted_upper ?? null]);
        await c.query(`UPDATE prediction_runs SET status='succeeded',model_version=$2,recommendation_rule_version=$3,explanation=$4,explanation_source=$5,explanation_error_code=$6,completed_at=now() WHERE id=$1`, [id, forecast.model_version, forecast.recommendation_rule_version, explanation, explanationSource, explanationError]);
      });
      return { data: await this.get(id), status: 201 };
    } catch (e) {
      const error = e instanceof ApiError ? e : new ApiError('INTERNAL_ERROR', 500);
      await this.db.query("UPDATE prediction_runs SET status='failed',error_code=$2,completed_at=now() WHERE id=$1 AND status='processing'", [id, error.code]);
      error.meta = { ...error.meta, prediction_run_id: id }; throw error;
    }
  }
}
