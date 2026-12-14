import { today, addDays, daysBetween, formatTanggal, transaction } from './core.js';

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
            `SELECT product_id,sale_date,quantity_sold,quantity_produced,waste_quantity,total_amount,is_inferred_zero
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
      reference_date: currentDate,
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
  const dates = [...new Set(payload.history.map((r) => r.sale_date))].sort();
  const referenceDate = payload.reference_date || (payload.target_date ? addDays(payload.target_date, -1) : null);
  const missingEntries = [];
  const products = payload.products.map((p) => {
    const rows = byProduct.get(p.product_id);
    const recordedDates = new Set(rows.map((r) => r.sale_date));
    const missingDates = dates.filter((date) => !recordedDates.has(date));
    for (const sale_date of missingDates)
      missingEntries.push({ product_id: p.product_id, product_name: p.name, sale_date });
    const latest = rows.reduce((last, r) => (!last || r.sale_date > last ? r.sale_date : last), null);
    const age = latest && referenceDate ? daysBetween(latest, referenceDate) - 1 : null;
    const recorded = rows.length; // daily_sales has a unique constraint on product/date.
    const productionRecorded = rows.filter(
      (r) => r.quantity_produced !== null && r.quantity_produced !== undefined,
    ).length;
    return {
      product_id: p.product_id,
      product_name: p.name,
      unit_label: p.unit_label,
      data_ready: recorded >= requiredDays && missingDates.length === 0,
      data_fresh: age !== null && age <= 1,
      data_age_days: age,
      missing_product_dates: missingDates.length,
      observed_days: rows.filter((r) => !r.is_inferred_zero).length,
      inferred_zero_days: rows.filter((r) => r.is_inferred_zero).length,
      recorded_days: recorded,
      required_days: requiredDays,
      missing_days: Math.max(0, requiredDays - recorded),
      latest_sale_date: latest,
      production_recorded_days: productionRecorded,
      production_missing_days: recorded - productionRecorded,
    };
  });
  const blockingCode = !products.length
    ? 'NO_ACTIVE_PRODUCTS'
    : products.some((p) => p.recorded_days < requiredDays)
      ? 'INSUFFICIENT_HISTORY'
      : missingEntries.length
        ? 'INCOMPLETE_HISTORY'
        : null;
  const fresh = products.length > 0 && products.every((p) => p.data_fresh);
  const oldestProductDate = products.map((p) => p.latest_sale_date).filter(Boolean).sort()[0];
  return {
    data_ready: blockingCode === null,
    data_fresh: fresh,
    operational_ready: blockingCode === null && fresh,
    missing_entries_count: missingEntries.length,
    missing_entries: missingEntries.slice(0, 50),
    blocking_code: blockingCode,
    target_date: payload.target_date,
    timezone: payload.timezone,
    history_window: payload.history_window,
    required_days: requiredDays,
    products,
    latest_sale_date: payload.latest_sale_date ?? null,
    data_age_days: payload.data_age_days ?? null,
    note:
      products.some((p) => p.data_age_days > 1)
        ? `${
            products.every((p) => p.latest_sale_date === oldestProductDate)
              ? 'Data penjualan terakhir tercatat'
              : 'Ada produk yang data penjualan terakhirnya tercatat'
          } ${formatTanggal(oldestProductDate)}, jadi rekomendasi memakai data lama. Tambahkan penjualan terbaru sebelum dipakai untuk keputusan produksi.`
        : null,
  };
}
