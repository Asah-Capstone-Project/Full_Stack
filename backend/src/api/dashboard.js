import { readFile } from 'node:fs/promises';
import Joi from 'joi';
import bundledInsights from '../../data/insights.json' with { type: 'json' };
import { dateRange, daysBetween, normalizeName, ratio, validDate } from './core.js';
import { saleFilter } from './sales.js';

const date = Joi.string().custom((v, h) => (validDate(v) ? v : h.error('date.invalid')));
const insightsSchema = Joi.object({
  dataset_version: Joi.string().required(),
  generated_at: Joi.string().isoDate().required(),
  items: Joi.array()
    .items(
      Joi.object({
        id: Joi.string().required(),
        title: Joi.string().max(80).required(),
        description: Joi.string().max(300).required(),
        category: Joi.string().valid('tren', 'sisa', 'produk', 'lainnya').required(),
        period_start: date.required(),
        period_end: date.required(),
        product_ids: Joi.array().items(Joi.string().guid()),
        product_names: Joi.array().items(Joi.string().min(1)).min(1),
      }).xor('product_ids', 'product_names'),
    )
    .unique('id')
    .required(),
});

// Report totals only when production is known for every recorded sale in this
// group. A partial sum must not look like the total for the whole period/product.
function productionTotals(row) {
  const recorded = Number(row?.recorded_entries ?? 0);
  const known = Number(row?.production_recorded_entries ?? 0);
  const complete = recorded > 0 && known === recorded;
  const produced = complete ? Number(row.total_produced) : null;
  const waste = complete ? Number(row.total_waste) : null;
  return {
    total_produced: produced,
    total_waste: waste,
    waste_rate_percent: ratio(waste, produced),
    recorded_entries: recorded,
    production_recorded_entries: known,
    production_missing_entries: recorded - known,
    production_completeness_percent: ratio(known, recorded),
  };
}

export class DashboardService {
  constructor(db, config) {
    this.db = db;
    this.config = config;
  }
  period(f) {
    return { from: f.date_from, to: f.date_to };
  }
  async products(f) {
    return (
      await this.db.query(
        `SELECT id,name FROM products WHERE ${f.product_id ? 'id=$1' : "is_active=true OR EXISTS(SELECT 1 FROM daily_sales s WHERE s.product_id=products.id AND s.data_origin='actual' AND s.sale_date BETWEEN $1 AND $2)"} ORDER BY name`,
        f.product_id ? [f.product_id] : [f.date_from, f.date_to],
      )
    ).rows;
  }
  async summary(f) {
    const { values, where } = saleFilter(f);
    const r = (
      await this.db.query(
        `SELECT COALESCE(sum(total_amount),0)::numeric(24,2) AS total_revenue,COALESCE(sum(quantity_sold),0) AS total_sold,sum(quantity_produced) AS total_produced,sum(waste_quantity) AS total_waste,count(*) AS recorded_entries,count(quantity_produced) AS production_recorded_entries,count(*) FILTER (WHERE is_inferred_zero) AS inferred_zero_entries FROM daily_sales s WHERE ${where}`,
        values,
      )
    ).rows[0];
    const expected = (await this.products(f)).length * daysBetween(f.date_from, f.date_to);
    const inferred = Number(r.inferred_zero_entries ?? 0);
    const observed = Number(r.recorded_entries) - inferred;
    return {
      period: this.period(f),
      total_revenue: r.total_revenue,
      total_sold: Number(r.total_sold),
      ...productionTotals(r),
      expected_entries: expected,
      inferred_zero_entries: inferred,
      observed_entries: observed,
      completeness_percent: ratio(observed, expected),
    };
  }
  async trend(f) {
    const { values, where } = saleFilter(f);
    const rows = (
      await this.db.query(
        `SELECT product_id,sale_date,quantity_sold,quantity_produced FROM daily_sales s WHERE ${where}`,
        values,
      )
    ).rows;
    const map = new Map(rows.map((r) => [`${r.product_id}:${r.sale_date}`, r]));
    return {
      period: this.period(f),
      series: (await this.products(f)).map((p) => ({
        product_id: p.id,
        product_name: p.name,
        points: dateRange(f.date_from, f.date_to).map((d) => ({
          date: d,
          quantity_sold: map.get(`${p.id}:${d}`)?.quantity_sold ?? null,
          quantity_produced: map.get(`${p.id}:${d}`)?.quantity_produced ?? null,
        })),
      })),
    };
  }
  async waste(f) {
    const { values, where } = saleFilter(f);
    const rows = (
      await this.db.query(
        `SELECT sale_date,sum(quantity_produced) AS total_produced,sum(waste_quantity) AS total_waste,count(*) AS recorded_entries,count(quantity_produced) AS production_recorded_entries FROM daily_sales s WHERE ${where} GROUP BY sale_date`,
        values,
      )
    ).rows;
    const map = new Map(rows.map((r) => [r.sale_date, r]));
    return {
      period: this.period(f),
      points: dateRange(f.date_from, f.date_to).map((d) => {
        return { date: d, ...productionTotals(map.get(d)) };
      }),
    };
  }
  async topProducts(f) {
    const { values, where } = saleFilter(f);
    const rows = (
      await this.db.query(
        `SELECT p.id AS product_id,p.name AS product_name,sum(s.quantity_sold) AS total_sold,sum(s.total_amount)::numeric(24,2) AS total_revenue,sum(s.waste_quantity) AS total_waste,sum(s.quantity_produced) AS total_produced,count(*) AS recorded_entries,count(s.quantity_produced) AS production_recorded_entries FROM daily_sales s JOIN products p ON p.id=s.product_id WHERE ${where} GROUP BY p.id,p.name ORDER BY total_sold DESC,p.name`,
        values,
      )
    ).rows;
    return rows.map((r, i) => ({
      rank: i + 1,
      product_id: r.product_id,
      product_name: r.product_name,
      total_sold: Number(r.total_sold),
      total_revenue: r.total_revenue,
      ...productionTotals(r),
    }));
  }
  async evaluation(f) {
    const values = [f.date_from, f.date_to];
    let where = 'target_date BETWEEN $1 AND $2';
    if (f.product_id) {
      values.push(f.product_id);
      where += ' AND product_id=$3';
    }
    const rows = (
      await this.db.query(
        `SELECT target_date,product_id,product_name_snapshot AS product_name,predicted_demand,recommended_quantity,actual_quantity AS actual_sold,absolute_error::numeric(18,3),absolute_percentage_error::numeric(18,2) FROM v_prediction_evaluation WHERE ${where} ORDER BY target_date,product_name_snapshot`,
        values,
      )
    ).rows;
    const m = (
      await this.db.query(
        `SELECT avg(absolute_error)::numeric(18,3) AS mae,avg(absolute_percentage_error)::numeric(18,2) AS mape_percent,count(absolute_error)::int AS mae_sample_count,count(absolute_percentage_error)::int AS mape_sample_count,count(*) FILTER(WHERE actual_quantity=0)::int AS zero_actual_count FROM v_prediction_evaluation WHERE ${where}`,
        values,
      )
    ).rows[0];
    return { period: this.period(f), metrics: m, rows };
  }
  async insights(f) {
    const empty = {
      dataset_version: null,
      generated_at: null,
      items: [],
      note: 'Temuan DS belum tersedia untuk periode dan produk ini.',
    };
    let raw = bundledInsights;
    if (this.config.insightsFile) {
      try {
        raw = JSON.parse(await readFile(this.config.insightsFile, 'utf8'));
      } catch (e) {
        if (e.code !== 'ENOENT') console.error('Berkas insights tidak valid.');
        return empty;
      }
    }
    const { error, value } = insightsSchema.validate(raw);
    if (error) return empty;
    // UUID berbeda antar database; temuan bawaan dihubungkan lewat nama master.
    const names = value.items.some((i) => i.product_names)
      ? new Map(
          (await this.db.query('SELECT id,name FROM products')).rows.map((p) => [
            normalizeName(p.name),
            p.id,
          ]),
        )
      : new Map();
    const resolved = value.items.flatMap((i) => {
      if (!i.product_names) return [i];
      const { product_names, ...item } = i;
      const ids = product_names.map((name) => names.get(normalizeName(name)));
      return ids.every(Boolean) ? [{ ...item, product_ids: ids }] : [];
    });
    const matching = resolved.filter(
      (i) =>
        i.period_start <= i.period_end &&
        (!f.product_id || !i.product_ids.length || i.product_ids.includes(f.product_id)),
    );
    // Setiap temuan membawa periodenya sendiri; FE menampilkannya di kartu.
    const overlapping = matching.filter(
      (i) => i.period_start <= f.date_to && i.period_end >= f.date_from,
    );
    const items = overlapping.length ? overlapping : matching;
    const start = items.map((i) => i.period_start).sort()[0];
    const end = items.map((i) => i.period_end).sort().at(-1);
    return {
      dataset_version: value.dataset_version,
      generated_at: new Date(value.generated_at),
      items,
      note: !items.length
        ? empty.note
        : overlapping.length
          ? null
          : `Belum ada temuan DS untuk periode ini. Ditampilkan temuan terbaru periode ${start} s.d. ${end}.`,
    };
  }
  async lastUpdate() {
    const sales = (
      await this.db.query(
        "SELECT min(sale_date) AS first_sale_date,max(sale_date) AS last_sale_date,max(updated_at) AS last_sale_recorded_at,count(*)::int AS total_entries FROM daily_sales WHERE data_origin='actual'",
      )
    ).rows[0];
    const prediction =
      (
        await this.db.query(
          'SELECT id,target_date,status,completed_at FROM prediction_runs ORDER BY created_at DESC,id DESC LIMIT 1',
        )
      ).rows[0] ?? null;
    return {
      ...sales,
      available_period: { from: sales.first_sale_date, to: sales.last_sale_date },
      last_prediction: prediction,
    };
  }
}
