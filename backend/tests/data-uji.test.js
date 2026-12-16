import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { PRODUCT_IDS, deleteTeamData, inspectTestData, resetOperationalData } from '../tools/data-uji.js';
import { config } from './helpers.js';

const connectionString = process.env.TEST_DATABASE_URL;
test('alat data uji: laporan, hapus data tim tanpa menyentuh DS, reset dan ID produk baku', { skip: !connectionString, timeout: 60000 }, async () => {
  assert.match(new URL(connectionString).pathname, /(?:^|_)(test)(?:_|$)/);
  pg.types.setTypeParser(1082, (v) => v);
  const schema = `test_data_uji_${randomUUID().replaceAll('-', '')}`;
  const admin = new pg.Pool({ connectionString, connectionTimeoutMillis: 5000 });
  await admin.query(`CREATE SCHEMA ${schema}`);
  const db = new pg.Pool({ connectionString, options: `-c search_path=${schema}`, connectionTimeoutMillis: 5000 });
  const sql = async (name) => (await readFile(new URL(`../sql/${name}`, import.meta.url), 'utf8')).replaceAll('backend_archive', `${schema}_archive`);
  try {
    for (const name of ['Bananettes_Schema.sql', 'Bananettes_Produksi_Opsional_v1.3.sql', 'Bananettes_Seed_Produk.sql', 'Bananettes_Sederhana_v1.4.sql', 'Bananettes_Status_Laku_v1.5.sql'])
      await db.query(await sql(name));
    // Database lama memakai UUID acak hasil seed sebelum v1.4.1.
    await db.query('UPDATE products SET id=gen_random_uuid()');
    const [p1, p2] = (await db.query('SELECT id FROM products ORDER BY name')).rows.map((r) => r.id);
    const insertUser = async (name, email) => (await db.query("INSERT INTO users(full_name,email,password_hash) VALUES($1,$2,'x') RETURNING id", [name, email])).rows[0].id;
    const ownerId = await insertUser('Pemilik', 'pemilik@contoh.test');
    const teamId = await insertUser('Tim Penguji', 'tim@contoh.test');
    const ds = randomUUID(), upload = randomUUID();
    const sale = (product, date, by, importId = null, inferred = false) => db.query(
      'INSERT INTO daily_sales(product_id,sale_date,quantity_sold,total_amount,quantity_produced,created_by,import_id,is_inferred_zero) VALUES($1,$2,$3,$4,NULL,$5,$6,$7)',
      [product, date, inferred ? 0 : 2, inferred ? '0' : '20000', by, importId, inferred]);
    await sale(p1, '2026-10-30', teamId, ds);
    await sale(p2, '2026-10-30', teamId, ds, true);
    await sale(p1, '2026-10-31', ownerId, ds);
    await sale(p2, '2026-10-31', ownerId, ds, true);
    await sale(p1, '2026-12-01', ownerId);
    await sale(p2, '2026-12-02', teamId);
    await sale(p1, '2026-12-03', teamId, upload);
    const run = async (by) => {
      const id = (await db.query(`INSERT INTO prediction_runs(requested_by,request_key,target_date,history_start_date,history_end_date,input_snapshot,status,error_code,completed_at)
        VALUES($1,gen_random_uuid(),'2026-11-01','2026-10-01','2026-10-31','{}','failed','AI_TIMEOUT',now()) RETURNING id`, [by])).rows[0].id;
      await db.query("INSERT INTO prediction_items(prediction_run_id,product_id,product_name_snapshot,predicted_demand,recommended_quantity) VALUES($1,$2,'Banana Cake',1,1)", [id, p1]);
    };
    await run(ownerId); await run(teamId);

    const before = await inspectTestData(db, config);
    assert.deepEqual([before.sales.total, before.sales.ds_rows, before.sales.inferred_zero], [7, 4, 2]);
    assert.deepEqual([before.sales.ds_from, before.sales.ds_to], ['2026-10-30', '2026-10-31']);
    assert.deepEqual(before.outside.map((o) => [o.sale_date, o.from_upload, o.created_by]), [
      ['2026-12-01', false, 'pemilik@contoh.test'], ['2026-12-02', false, 'tim@contoh.test'], ['2026-12-03', true, 'tim@contoh.test'],
    ]);
    assert.equal(before.products.some((p) => p.fixed_id), false);
    assert.equal(before.readiness.blocking_code, 'INSUFFICIENT_HISTORY');

    await assert.rejects(deleteTeamData(db, 'tidak-ada@contoh.test'), /tidak ditemukan/);
    assert.deepEqual(await deleteTeamData(db, 'TIM@contoh.test'), { sales: 2, prediction_runs: 1, prediction_items: 1 });
    const after = await inspectTestData(db, config);
    assert.equal(after.sales.ds_rows, 4, 'baris DS yang diunggah akun tim tetap ada');
    assert.deepEqual(after.outside.map((o) => o.created_by), ['pemilik@contoh.test']);
    assert.deepEqual(after.predictions.map((p) => p.requested_by), ['pemilik@contoh.test']);

    assert.deepEqual(await resetOperationalData(db), { sales: 5, prediction_runs: 1, prediction_items: 1, product_ids_fixed: 3 });
    const reset = await inspectTestData(db, config);
    assert.equal(reset.sales.total, 0);
    assert.deepEqual(reset.predictions, []);
    assert.deepEqual(Object.fromEntries(reset.products.map((p) => [p.name.toLowerCase(), p.id])), PRODUCT_IDS);
    assert.equal(reset.users.length, 2, 'akun tidak dihapus');
    assert.deepEqual((await resetOperationalData(db)).product_ids_fixed, 0);
  } finally {
    await db.end();
    await admin.query(`DROP SCHEMA ${schema} CASCADE; DROP SCHEMA IF EXISTS ${schema}_archive CASCADE`);
    await admin.end();
  }
});
