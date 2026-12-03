import { today, addDays, daysBetween, transaction } from './core.js';

// Both the diagnostic endpoint and prediction creation use this same snapshot.
export async function loadPredictionHistory(db, config, now = new Date()) {
  const currentDate = today(config.timezone, now);
  const target = addDays(currentDate, 1);
  return transaction(db, async (c) => {
    await c.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY');
    const products = (
      await c.query(
        'SELECT id AS product_id,name,unit_label FROM products WHERE is_active=true ORDER BY name',
      )
    ).rows;
    const latest = products.length
      ? (
          await c.query(
            `SELECT max(sale_date) AS latest_sale_date FROM daily_sales
      WHERE data_origin='actual' AND product_id=ANY($1::uuid[]) AND sale_date <= $2`,
            [products.map((p) => p.product_id), currentDate],
          )
        ).rows[0]?.latest_sale_date
      : null;
    // Data historis DS tetap bisa dipakai. Tanggal asli tidak digeser ke hari ini.
    const end = latest || currentDate;
    const start = addDays(end, 1 - config.historyDays);
    const history = products.length
      ? (
          await c.query(
            `SELECT product_id,sale_date,quantity_sold,quantity_produced,waste_quantity,total_amount
      FROM daily_sales WHERE data_origin='actual' AND product_id=ANY($1::uuid[]) AND sale_date BETWEEN $2 AND $3 ORDER BY sale_date,product_id`,
            [products.map((p) => p.product_id), start, end],
          )
        ).rows
      : [];
    return {
      contract_version: '1',
      target_date: target,
      timezone: config.timezone,
      products,
      latest_sale_date: latest ?? null,
      data_age_days: latest ? daysBetween(latest, currentDate) - 1 : null,
      history_window: { start_date: start, end_date: end, missing_dates: 'omitted' },
      history,
    };
  });
}

export function assessPredictionHistory(payload, requiredDays) {
  const byProduct = new Map(payload.products.map((p) => [p.product_id, []]));
  for (const row of payload.history) byProduct.get(row.product_id)?.push(row);
  const products = payload.products.map((p) => {
    const rows = byProduct.get(p.product_id);
    const recorded = rows.length; // daily_sales has a unique constraint on product/date.
    const productionRecorded = rows.filter(
      (r) => r.quantity_produced !== null && r.quantity_produced !== undefined,
    ).length;
    return {
      product_id: p.product_id,
      product_name: p.name,
      unit_label: p.unit_label,
      data_ready: recorded >= requiredDays,
      recorded_days: recorded,
      required_days: requiredDays,
      missing_days: Math.max(0, requiredDays - recorded),
      latest_sale_date: rows.reduce(
        (latest, r) => (!latest || r.sale_date > latest ? r.sale_date : latest),
        null,
      ),
      production_recorded_days: productionRecorded,
      production_missing_days: recorded - productionRecorded,
    };
  });
  const blockingCode = !products.length
    ? 'NO_ACTIVE_PRODUCTS'
    : products.some((p) => !p.data_ready)
      ? 'INSUFFICIENT_HISTORY'
      : null;
  return {
    data_ready: blockingCode === null,
    blocking_code: blockingCode,
    target_date: payload.target_date,
    timezone: payload.timezone,
    history_window: payload.history_window,
    required_days: requiredDays,
    products,
    latest_sale_date: payload.latest_sale_date ?? null,
    data_age_days: payload.data_age_days ?? null,
    note:
      payload.data_age_days > 1
        ? `Data terakhir ${payload.latest_sale_date}; rekomendasi menggunakan riwayat lama. Tambahkan penjualan terbaru agar lebih relevan.`
        : null,
  };
}
