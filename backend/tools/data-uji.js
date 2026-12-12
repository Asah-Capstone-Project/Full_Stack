import { transaction } from '../src/api/core.js';
import { assessPredictionHistory, loadPredictionHistory } from '../src/api/prediction-readiness.js';

// ID baku produk: sama dengan contoh Kontrak API dan pemetaan migrasi v1.2.
export const PRODUCT_IDS = {
  'banana strudel': '11111111-1111-4111-8111-111111111111',
  'banana nugget': '22222222-2222-4222-8222-222222222222',
  'banana cake': '33333333-3333-4333-8333-333333333333',
};
// Hasil rekonsiliasi CSV bersih DS Juni s.d. Oktober 2026.
export const DS_EXPECTED = { rows: 390, inferredZero: 181 };
// Unggahan DS dikenali dari baris nol asumsi, yang hanya dibuat oleh format CSV DS.
const DS_GROUPS =
  'SELECT DISTINCT import_id FROM daily_sales WHERE is_inferred_zero AND import_id IS NOT NULL';
const OUTSIDE_DS = `(s.import_id IS NULL OR s.import_id NOT IN (${DS_GROUPS}))`;

export async function inspectTestData(db, config) {
  const users = (
    await db.query('SELECT full_name,email,is_active FROM users ORDER BY created_at,email')
  ).rows;
  const products = (await db.query('SELECT id,name,is_active FROM products ORDER BY name')).rows.map(
    (p) => ({ ...p, fixed_id: PRODUCT_IDS[p.name.trim().toLowerCase()] === p.id }),
  );
  const sales = (
    await db.query(`SELECT count(*)::int AS total,
      count(*) FILTER (WHERE NOT ${OUTSIDE_DS})::int AS ds_rows,
      count(*) FILTER (WHERE s.is_inferred_zero)::int AS inferred_zero,
      min(s.sale_date) FILTER (WHERE NOT ${OUTSIDE_DS}) AS ds_from,
      max(s.sale_date) FILTER (WHERE NOT ${OUTSIDE_DS}) AS ds_to
      FROM daily_sales s WHERE s.data_origin='actual'`)
  ).rows[0];
  const outside = (
    await db.query(`SELECT s.sale_date,p.name AS product_name,s.quantity_sold,s.total_amount,
      s.import_id IS NOT NULL AS from_upload,u.email AS created_by
      FROM daily_sales s JOIN products p ON p.id=s.product_id JOIN users u ON u.id=s.created_by
      WHERE s.data_origin='actual' AND ${OUTSIDE_DS} ORDER BY s.sale_date,p.name`)
  ).rows;
  const predictions = (
    await db.query(`SELECT r.status,r.error_code,r.explanation_source,r.explanation_error_code,
      u.email AS requested_by,count(*)::int AS runs
      FROM prediction_runs r JOIN users u ON u.id=r.requested_by
      GROUP BY 1,2,3,4,5 ORDER BY runs DESC,1,5`)
  ).rows;
  const readiness = assessPredictionHistory(
    await loadPredictionHistory(db, config),
    config.minHistoryDays,
  );
  return { users, products, sales, outside, predictions, readiness };
}

export async function deleteTeamData(db, email) {
  return transaction(db, async (c) => {
    const user = (
      await c.query('SELECT id FROM users WHERE lower(btrim(email))=lower(btrim($1))', [email])
    ).rows[0];
    if (!user) throw new Error('Akun tim penguji tidak ditemukan.');
    const items = await c.query(
      'DELETE FROM prediction_items WHERE prediction_run_id IN (SELECT id FROM prediction_runs WHERE requested_by=$1)',
      [user.id],
    );
    const runs = await c.query('DELETE FROM prediction_runs WHERE requested_by=$1', [user.id]);
    // Baris unggahan DS tetap dipertahankan walaupun diunggah akun tim.
    const sales = await c.query(`DELETE FROM daily_sales s WHERE s.created_by=$1 AND ${OUTSIDE_DS}`, [
      user.id,
    ]);
    return { sales: sales.rowCount, prediction_runs: runs.rowCount, prediction_items: items.rowCount };
  });
}

// Mengosongkan data operasional sebelum impor ulang DS; akun dan produk tetap ada.
export async function resetOperationalData(db) {
  return transaction(db, async (c) => {
    const items = await c.query('DELETE FROM prediction_items');
    const runs = await c.query('DELETE FROM prediction_runs');
    const sales = await c.query('DELETE FROM daily_sales');
    let products = 0;
    // Aman setelah penjualan dan prediksi kosong karena tidak ada lagi baris yang merujuk produk.
    for (const [name, id] of Object.entries(PRODUCT_IDS))
      products += (
        await c.query('UPDATE products SET id=$1 WHERE lower(btrim(name))=$2 AND id<>$1', [id, name])
      ).rowCount;
    return {
      sales: sales.rowCount,
      prediction_runs: runs.rowCount,
      prediction_items: items.rowCount,
      product_ids_fixed: products,
    };
  });
}
