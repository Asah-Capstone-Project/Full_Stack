import { addDays, today, transaction } from '../src/api/core.js';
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

// Database akun terpisah: sisakan satu unggahan DS utama (390/181), kosongkan prediksi.
export async function keepDsOnly(db) {
  return transaction(db, async (c) => {
    const groups = (
      await c.query(`SELECT import_id FROM daily_sales WHERE import_id IS NOT NULL GROUP BY import_id
        HAVING count(*)=$1 AND count(*) FILTER (WHERE is_inferred_zero)=$2`, [DS_EXPECTED.rows, DS_EXPECTED.inferredZero])
    ).rows;
    if (groups.length !== 1)
      throw new Error(`Ditemukan ${groups.length} unggahan DS ${DS_EXPECTED.rows}/${DS_EXPECTED.inferredZero}, harus tepat 1. Dibatalkan.`);
    const items = await c.query('DELETE FROM prediction_items');
    const runs = await c.query('DELETE FROM prediction_runs');
    const sales = await c.query('DELETE FROM daily_sales WHERE import_id IS DISTINCT FROM $1', [groups[0].import_id]);
    const left = (
      await c.query(`SELECT count(*)::int AS rows,count(*) FILTER (WHERE is_inferred_zero)::int AS inferred_zero
        FROM daily_sales WHERE data_origin='actual'`)
    ).rows[0];
    if (left.rows !== DS_EXPECTED.rows || left.inferred_zero !== DS_EXPECTED.inferredZero)
      throw new Error(
        `Sisa data DS ${left.rows}/${left.inferred_zero}, bukan ${DS_EXPECTED.rows}/${DS_EXPECTED.inferredZero}. Dibatalkan.`,
      );
    return { sales: sales.rowCount, prediction_runs: runs.rowCount, prediction_items: items.rowCount, ds_rows: left.rows };
  });
}

// Data fiktif untuk akun demo publik: bukan penjualan asli, angka tetap sama setiap kali dibuat.
export function dummySales(products, endDate, days = 60) {
  let seed = 2026;
  const random = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const profile = [
    { base: 16, price: 15000 },
    { base: 24, price: 20000 },
    { base: 10, price: 30000 },
  ];
  const rows = [];
  for (let d = days - 1; d >= 0; d--) {
    const date = addDays(endDate, -d);
    const weekend = [0, 6].includes(new Date(`${date}T00:00:00Z`).getUTCDay());
    products.forEach((product, i) => {
      const { base, price } = profile[i % profile.length];
      const sold = Math.max(0, Math.round(base * (weekend ? 1.3 : 1) + (random() - 0.5) * 8));
      rows.push({ product_id: product.id, sale_date: date, quantity_sold: sold, total_amount: sold * price, quantity_produced: sold + Math.floor(random() * 4) });
    });
  }
  return rows;
}

// Database akun demo publik: semua penjualan dan prediksi diganti data fiktif.
export async function replaceWithDummy(db, userId, timezone) {
  return transaction(db, async (c) => {
    const items = await c.query('DELETE FROM prediction_items');
    const runs = await c.query('DELETE FROM prediction_runs');
    const sales = await c.query('DELETE FROM daily_sales');
    const products = (await c.query('SELECT id FROM products WHERE is_active=true ORDER BY name')).rows;
    if (!products.length) throw new Error('Tidak ada produk aktif. Dibatalkan.');
    const rows = dummySales(products, addDays(today(timezone), -1));
    await c.query(
      `INSERT INTO daily_sales(product_id,sale_date,quantity_sold,total_amount,quantity_produced,created_by)
       SELECT p,d,s,a,q,$6 FROM unnest($1::uuid[],$2::date[],$3::int[],$4::numeric[],$5::int[]) AS t(p,d,s,a,q)`,
      [rows.map((r) => r.product_id), rows.map((r) => r.sale_date), rows.map((r) => r.quantity_sold),
        rows.map((r) => r.total_amount), rows.map((r) => r.quantity_produced), userId],
    );
    return { sales: sales.rowCount, prediction_runs: runs.rowCount, prediction_items: items.rowCount, dummy_rows: rows.length };
  });
}
