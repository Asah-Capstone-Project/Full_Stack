import { ApiError, uuid, transaction, formatTanggal } from './core.js';
import { validateForecast } from './validation.js';
import { fallbackExplanation } from './ai.js';
import { buildExplanationPayload, validateExplanation } from './ai-contract.js';
import { loadPredictionHistory, assessPredictionHistory } from './prediction-readiness.js';

export class PredictionsService {
  constructor(db, config, ai) {
    this.db = db;
    this.config = config;
    this.ai = ai;
  }
  async readiness() {
    return assessPredictionHistory(
      await loadPredictionHistory(this.db, this.config),
      this.config.minHistoryDays,
    );
  }
  async recover() {
    await this.db.query(
      "UPDATE prediction_runs SET status='failed',error_code='PROCESSING_TIMEOUT',completed_at=now() WHERE status='processing' AND created_at < now()-interval '120 seconds'",
    );
  }
  async get(id) {
    const run = (await this.db.query('SELECT * FROM prediction_runs WHERE id=$1', [id])).rows[0];
    if (!run) throw new ApiError('NOT_FOUND', 404);
    return (await this.withItems([run]))[0];
  }
  async withItems(runs) {
    if (!runs.length) return [];
    const rows = (
      await this.db.query(
        'SELECT * FROM prediction_items WHERE prediction_run_id=ANY($1::uuid[]) ORDER BY product_name_snapshot',
        [runs.map((r) => r.id)],
      )
    ).rows;
    return runs.map((r) => ({
      id: r.id,
      status: r.status,
      target_date: r.target_date,
      history_start_date: r.history_start_date,
      history_end_date: r.history_end_date,
      model_version: r.model_version,
      recommendation_rule_version: r.recommendation_rule_version,
      data_age_days: r.input_snapshot.data_age_days ?? null,
      data_quality: r.input_snapshot.data_quality ?? null,
      note:
        r.input_snapshot.data_age_days > 1
          ? `Menggunakan data terakhir ${formatTanggal(r.input_snapshot.latest_sale_date)}; tambahkan penjualan terbaru agar rekomendasi lebih relevan.`
          : null,
      explanation:
        r.explanation === null || r.explanation === undefined
          ? null
          : {
              text: r.explanation,
              source: r.explanation_source,
              error_code: r.explanation_error_code,
            },
      error_code: r.error_code,
      items: rows
        .filter((i) => i.prediction_run_id === r.id)
        .map((i) => ({
          product_id: i.product_id,
          product_name: i.product_name_snapshot,
          unit_label:
            r.input_snapshot.products?.find((p) => p.product_id === i.product_id)?.unit_label ??
            'pcs',
          predicted_demand: i.predicted_demand,
          recommended_quantity: i.recommended_quantity,
          predicted_lower: i.predicted_lower,
          predicted_upper: i.predicted_upper,
          peluang_laku: i.peluang_laku ?? null,
          status_laku: i.status_laku ?? null,
        })),
      created_at: r.created_at,
      completed_at: r.completed_at,
    }));
  }
  async list(f) {
    await this.recover();
    const parts = [],
      values = [];
    for (const [k, op, col] of [
      ['status', '=', 'status'],
      ['date_from', '>=', 'target_date'],
      ['date_to', '<=', 'target_date'],
    ])
      if (f[k]) {
        values.push(f[k]);
        parts.push(`${col}${op}$${values.length}`);
      }
    const where = parts.length ? `WHERE ${parts.join(' AND ')}` : '';
    const total = Number(
      (await this.db.query(`SELECT count(*) AS n FROM prediction_runs ${where}`, values)).rows[0].n,
    );
    const runs = (
      await this.db.query(
        `SELECT * FROM prediction_runs ${where} ORDER BY created_at DESC,id DESC LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
        [...values, f.limit, (f.page - 1) * f.limit],
      )
    ).rows;
    return { data: await this.withItems(runs), meta: { page: f.page, limit: f.limit, total } };
  }
  async replay(key, userId) {
    const run = (
      await this.db.query(
        'SELECT id,status,requested_by FROM prediction_runs WHERE request_key=$1',
        [key],
      )
    ).rows[0];
    if (!run) return null;
    if (run.requested_by !== userId) throw new ApiError('NOT_FOUND', 404);
    if (run.status === 'processing')
      throw new ApiError('PREDICTION_IN_PROGRESS', 409, [], { prediction_run_id: run.id });
    return { data: await this.get(run.id), status: 200 };
  }
  async create(userId, requestKey, requestId) {
    const deadline = Date.now() + this.config.ai.totalTimeout;
    const key = requestKey || uuid();
    await this.recover();
    const replay = await this.replay(key, userId);
    if (replay) return replay;
    const payload = await loadPredictionHistory(this.db, this.config);
    const readiness = assessPredictionHistory(payload, this.config.minHistoryDays);
    if (readiness.blocking_code === 'NO_ACTIVE_PRODUCTS')
      throw new ApiError('NO_ACTIVE_PRODUCTS', 400);
    if (readiness.blocking_code === 'INCOMPLETE_HISTORY')
      throw new ApiError('INCOMPLETE_HISTORY', 400, readiness.missing_entries, {
        missing_entries_count: readiness.missing_entries_count,
      });
    if (!readiness.data_ready)
      throw new ApiError(
        'INSUFFICIENT_HISTORY',
        400,
        readiness.products
          .filter((p) => p.recorded_days < p.required_days)
          .map(({ product_id, product_name, recorded_days, required_days }) => ({
            product_id,
            product_name,
            recorded_days,
            required_days,
          })),
      );
    payload.data_quality = {
      data_fresh: readiness.data_fresh,
      operational_ready: readiness.operational_ready,
      observed_entries: readiness.products.reduce((n, p) => n + p.observed_days, 0),
      inferred_zero_entries: readiness.products.reduce((n, p) => n + p.inferred_zero_days, 0),
      note: readiness.note,
    };
    const {
      target_date: target,
      history_window: { start_date: start, end_date: end },
    } = payload;
    let id;
    try {
      id = (
        await this.db.query(
          `INSERT INTO prediction_runs(requested_by,request_key,target_date,history_start_date,history_end_date,input_snapshot)
        VALUES($1,$2,$3,$4,$5,$6) RETURNING id`,
          [userId, key, target, start, end, JSON.stringify(payload)],
        )
      ).rows[0].id;
    } catch (e) {
      if (e.code !== '23505') throw e;
      const repeat = await this.replay(key, userId);
      if (repeat) return repeat;
      const run = (
        await this.db.query(
          "SELECT id FROM prediction_runs WHERE target_date=$1 AND status='processing'",
          [target],
        )
      ).rows[0];
      throw new ApiError('PREDICTION_IN_PROGRESS', 409, [], { prediction_run_id: run?.id ?? null });
    }
    try {
      const forecast = validateForecast(
        await this.ai.post('/v1/forecast', payload, { deadline, requestId }),
        payload,
      );
      const byId = new Map(payload.products.map((p) => [p.product_id, p]));
      const explanationPayload = buildExplanationPayload(payload, forecast);
      let explanation,
        explanationSource = 'ai',
        explanationError = null;
      try {
        const result = await this.ai.post('/v1/explanations', explanationPayload, {
          deadline,
          requestId,
          explanation: true,
        });
        explanation = validateExplanation(result);
        if (readiness.note)
          explanation = validateExplanation({ explanation: `${readiness.note} ${explanation}` });
      } catch (e) {
        explanation = fallbackExplanation(payload, forecast.items);
        explanationSource = 'fallback';
        explanationError = e.code?.startsWith('EXPLANATION_') ? e.code : 'EXPLANATION_UNAVAILABLE';
      }
      await transaction(this.db, async (c) => {
        const current = (
          await c.query('SELECT status FROM prediction_runs WHERE id=$1 FOR UPDATE', [id])
        ).rows[0];
        if (current.status !== 'processing') throw new ApiError('AI_TIMEOUT', 504);
        for (const item of forecast.items)
          await c.query(
            `INSERT INTO prediction_items(prediction_run_id,product_id,product_name_snapshot,predicted_demand,recommended_quantity,predicted_lower,predicted_upper,peluang_laku,status_laku)
          VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
            [
              id,
              item.product_id,
              byId.get(item.product_id).name,
              item.predicted_demand,
              item.recommended_quantity,
              item.predicted_lower ?? null,
              item.predicted_upper ?? null,
              item.peluang_laku,
              item.status_laku,
            ],
          );
        await c.query(
          `UPDATE prediction_runs SET status='succeeded',model_version=$2,recommendation_rule_version=$3,explanation=$4,explanation_source=$5,explanation_error_code=$6,completed_at=now() WHERE id=$1`,
          [
            id,
            forecast.model_version,
            forecast.recommendation_rule_version,
            explanation,
            explanationSource,
            explanationError,
          ],
        );
      });
      return { data: await this.get(id), status: 201 };
    } catch (e) {
      const error = e instanceof ApiError ? e : new ApiError('INTERNAL_ERROR', 500);
      await this.db.query(
        "UPDATE prediction_runs SET status='failed',error_code=$2,completed_at=now() WHERE id=$1 AND status='processing'",
        [id, error.code],
      );
      error.meta = { ...error.meta, prediction_run_id: id };
      throw error;
    }
  }
}
