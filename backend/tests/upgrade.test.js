import test from 'node:test';
import assert from 'node:assert/strict';
import pg from 'pg';
import { runner } from 'node-pg-migrate';
import { fileURLToPath } from 'node:url';

const databaseUrl = process.env.TEST_UPGRADE_DATABASE_URL;
test('upgrade v0.1 preserves original tables, sales and identity mapping', { skip: !databaseUrl, timeout: 60000 }, async () => {
  assert.match(new URL(databaseUrl).pathname, /_upgrade_test$/);
  const db = new pg.Client({ connectionString: databaseUrl, connectionTimeoutMillis: 5000 }); await db.connect();
  const beforeEmail = process.env.SEED_OWNER_EMAIL, beforeOrigin = process.env.LEGACY_DATA_ORIGIN;
  const options = { databaseUrl, dir: fileURLToPath(new URL('../migrations', import.meta.url)), migrationsTable: 'pgmigrations', direction: 'up', log() {} };
  try {
    const existing = await db.query("SELECT to_regclass('public.users') AS users,to_regclass('public.pgmigrations') AS migrations");
    assert.deepEqual(existing.rows[0], { users: null, migrations: null }, 'Use an empty dedicated *_upgrade_test database');
    await runner({ ...options, count: 5 });
    await db.query("INSERT INTO users(id,username,password,fullname) VALUES('user-old','owner','hash-existing','Owner'); INSERT INTO products(id,name) VALUES('product-old','Banana Strudel'); INSERT INTO sales(id,sale_date,product_id,quantity_sold,total_price,quantity_produced) VALUES('sale-old','2026-01-01','product-old',3,1000,5); INSERT INTO predictions(id,target_date,explanation,explanation_source) VALUES('prediction-old','2026-01-02','Old explanation','template'); INSERT INTO prediction_items(id,prediction_id,product_id,predicted_demand,recommended_production) VALUES('item-old','prediction-old','product-old',4,5)");
    delete process.env.SEED_OWNER_EMAIL; delete process.env.LEGACY_DATA_ORIGIN;
    await assert.rejects(runner(options));
    assert.equal((await db.query('SELECT count(*) FROM sales')).rows[0].count, '1');
    process.env.SEED_OWNER_EMAIL = 'owner@example.test'; process.env.LEGACY_DATA_ORIGIN = 'actual';
    await runner({ ...options, count: 1 });
    // Upgrade a populated v1.2 database separately; retain its known production.
    const beforeV13 = (await db.query('SELECT id,quantity_sold,quantity_produced,waste_quantity,total_amount FROM daily_sales')).rows;
    await runner({ ...options, count: 1 });
    // A real v1.3 upload must remain traceable after its log moves to the archive.
    const importLog = (await db.query(`INSERT INTO sales_imports(uploaded_by,file_name,file_sha256,status,total_rows,inserted_rows,completed_at)
      SELECT created_by,'history.csv',repeat('a',64),'succeeded',1,1,now() FROM daily_sales LIMIT 1 RETURNING id`)).rows[0];
    await db.query('UPDATE daily_sales SET import_id=$1', [importLog.id]);
    await runner(options);
    assert.equal((await db.query("SELECT to_regclass('public.sales_imports') AS name")).rows[0].name, null);
    assert.equal((await db.query('SELECT id FROM backend_archive.sales_imports')).rows[0].id, importLog.id);
    assert.deepEqual((await db.query('SELECT import_id,is_inferred_zero FROM daily_sales')).rows[0], { import_id: importLog.id, is_inferred_zero: false });
    assert.deepEqual((await db.query('SELECT id,quantity_sold,quantity_produced,waste_quantity,total_amount FROM daily_sales')).rows, beforeV13);
    const sale = (await db.query('SELECT s.total_amount,s.quantity_sold,s.waste_quantity,s.data_origin,u.email FROM daily_sales s JOIN users u ON u.id=s.created_by')).rows[0];
    assert.deepEqual(sale, { total_amount: '1000.00', quantity_sold: 3, waste_quantity: 2, data_origin: 'actual', email: 'owner@example.test' });
    assert.equal((await db.query('SELECT count(*) FROM legacy_v01.sales')).rows[0].count, '1');
    assert.equal((await db.query('SELECT count(*) FROM legacy_v01.predictions')).rows[0].count, '1');
    assert.equal((await db.query('SELECT count(*) FROM legacy_v01.prediction_items')).rows[0].count, '1');
    assert.equal((await db.query('SELECT count(*) FROM prediction_runs')).rows[0].count, '0');
    assert.equal((await db.query('SELECT count(*) FROM legacy_v01.identity_map')).rows[0].count, '3');
    const historical = (await db.query("INSERT INTO daily_sales(product_id,sale_date,quantity_sold,total_amount,created_by) SELECT product_id,'2026-01-02',2,200,created_by FROM daily_sales LIMIT 1 RETURNING quantity_produced,waste_quantity")).rows[0];
    assert.deepEqual(historical, { quantity_produced: null, waste_quantity: null });
  } finally {
    if (beforeEmail === undefined) delete process.env.SEED_OWNER_EMAIL; else process.env.SEED_OWNER_EMAIL = beforeEmail;
    if (beforeOrigin === undefined) delete process.env.LEGACY_DATA_ORIGIN; else process.env.LEGACY_DATA_ORIGIN = beforeOrigin;
    await db.end();
  }
});
