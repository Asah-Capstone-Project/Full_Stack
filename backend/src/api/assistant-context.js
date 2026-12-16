import { addDays, daysBetween, today, transaction } from './core.js';
import { DashboardService } from './dashboard.js';

// AE serializes context with spaces, then truncates it at 4,000 characters.
// Bound the complete object instead of sending JSON that AE would cut mid-field.
export function boundAssistantContext(context) {
  const groups = [context.sales_summary?.products, context.latest_prediction?.items].filter(Boolean);
  while (JSON.stringify(context, null, 1).length > 3500) {
    const group = groups.filter((items) => items.length).sort((a, b) => b.length - a.length)[0];
    if (!group) return {};
    group.pop();
    context.omitted_product_entries = (context.omitted_product_entries || 0) + 1;
  }
  return context;
}

export async function loadAssistantContext(db, config, intent, now = new Date()) {
  // Guidance needs documents, not business figures. AE receives an empty context.
  if (intent === 'system_guide') return {};
  const currentDate = today(config.timezone, now);
  return transaction(db, async (c) => {
    await c.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY');
    const latest = (await c.query(
      "SELECT max(sale_date) AS latest_sale_date FROM daily_sales WHERE data_origin='actual' AND sale_date <= $1",
      [currentDate],
    )).rows[0]?.latest_sale_date ?? null;
    const run = (await c.query(
      `SELECT id,target_date,history_end_date,model_version,recommendation_rule_version,
        input_snapshot->'products' AS products_snapshot
       FROM prediction_runs WHERE status='succeeded' ORDER BY created_at DESC,id DESC LIMIT 1`,
    )).rows[0];
    if ((!latest && !run) || (intent === 'sales' && !latest) || (intent === 'prediction' && !run))
      return {};

    const context = {
      reference_date: currentDate,
      timezone: config.timezone,
      latest_prediction: null,
      sales_summary: null,
    };
    if (run) {
      const rows = (await c.query(
        `SELECT product_id,product_name_snapshot AS product_name,predicted_demand,recommended_quantity,
                status_laku,peluang_laku
         FROM prediction_items WHERE prediction_run_id=$1 ORDER BY product_name_snapshot LIMIT 21`,
        [run.id],
      )).rows;
      const units = new Map((run.products_snapshot || []).map((p) => [p.product_id, p.unit_label]));
      context.latest_prediction = {
        target_date: run.target_date,
        history_end_date: run.history_end_date,
        data_age_days: daysBetween(run.history_end_date, currentDate) - 1,
        is_for_tomorrow: run.target_date === addDays(currentDate, 1),
        model_version: run.model_version,
        recommendation_rule_version: run.recommendation_rule_version,
        note: 'Gunakan tanggal target persis; prediksi lama bukan rekomendasi untuk besok. Data lama perlu diperbarui sebelum dipakai untuk produksi.',
        items: rows.slice(0, 20).map(({ product_id, ...item }) => ({
          ...item, unit_label: units.get(product_id) ?? null,
        })),
        items_truncated: rows.length > 20,
      };
    }
    if (latest) {
      const period = { date_from: addDays(latest, -29), date_to: latest };
      const summary = await new DashboardService(c, config).summary(period);
      const products = (await c.query(
        `SELECT p.name AS product_name,p.unit_label,sum(s.quantity_sold) AS total_sold,
          sum(s.total_amount)::numeric(24,2) AS total_revenue
         FROM daily_sales s JOIN products p ON p.id=s.product_id
         WHERE s.data_origin='actual' AND s.sale_date BETWEEN $1 AND $2
         GROUP BY p.id,p.name,p.unit_label ORDER BY p.name LIMIT 21`,
        [period.date_from, period.date_to],
      )).rows;
      context.sales_summary = {
        period: summary.period,
        latest_sale_date: latest,
        data_age_days: daysBetween(latest, currentDate) - 1,
        scope: 'Produk reguler dalam sistem; bukan seluruh transaksi toko. Periode mengikuti data terakhir, bukan otomatis bulan ini. null berarti belum diketahui.',
        total_sold: summary.total_sold,
        total_revenue: summary.total_revenue,
        total_produced: summary.total_produced,
        total_waste: summary.total_waste,
        observed_entries: summary.observed_entries,
        inferred_zero_entries: summary.inferred_zero_entries,
        products: products.slice(0, 20).map((p) => ({ ...p, total_sold: Number(p.total_sold) })),
        products_truncated: products.length > 20,
      };
    }
    return boundAssistantContext(context);
  });
}
