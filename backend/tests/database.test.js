import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import bcrypt from 'bcrypt';
import createApplication from '../src/api/app.js';
import { ApiError, today, addDays } from '../src/api/core.js';
import { mockForecast, mockExplanation } from '../tools/mock-ai.js';
import { HEADERS } from '../src/api/imports.js';
import { makeWorkbook } from '../src/api/xlsx.js';
import { config, inject, multipart } from './helpers.js';

const connectionString = process.env.TEST_DATABASE_URL;
test('PostgreSQL integration: actual schema, constraints, transactions and API', { skip: !connectionString, timeout: 60000 }, async (t) => {
  assert.match(new URL(connectionString).pathname, /(?:^|_)(test)(?:_|$)/, 'TEST_DATABASE_URL must identify a dedicated *_test database');
  pg.types.setTypeParser(1082, (v) => v);
  const schema = `test_v12_${randomUUID().replaceAll('-', '')}`;
  const admin = new pg.Pool({ connectionString, connectionTimeoutMillis: 5000 });
  await admin.query(`CREATE SCHEMA ${schema}`);
  const db = new pg.Pool({ connectionString, options: `-c search_path=${schema}`, connectionTimeoutMillis: 5000 });
  const state = { failForecast: false, failExplanation: false, calls: 0, pause: null };
  const ai = { post: async (path, payload) => {
    state.calls++;
    if (path === '/v1/forecast') { if (state.pause) await state.pause; if (state.failForecast) throw new ApiError('AI_UNAVAILABLE', 503); return mockForecast(payload); }
    if (state.failExplanation) throw new ApiError('EXPLANATION_TIMEOUT', 504);
    return mockExplanation(payload);
  } };
  try {
    await db.query(await readFile(new URL('../sql/Bananettes_Schema.sql', import.meta.url), 'utf8'));
    await db.query(await readFile(new URL('../sql/Bananettes_Produksi_Opsional_v1.3.sql', import.meta.url), 'utf8'));
    await db.query(await readFile(new URL('../sql/Bananettes_Seed_Produk.sql', import.meta.url), 'utf8'));
    await t.test('canonical SQL constraint checks from v1.2 reference', async () => {
      const sql = await readFile(new URL('../sql/Bananettes_Uji_Skema.sql', import.meta.url), 'utf8');
      await db.query(sql.replace(/^\\set.*$/gm, ''));
    });
    const simpleSql = await readFile(new URL('../sql/Bananettes_Sederhana_v1.4.sql', import.meta.url), 'utf8');
    await db.query(simpleSql.replaceAll('backend_archive', `${schema}_archive`));
    await db.query(await readFile(new URL('../sql/Bananettes_Status_Laku_v1.5.sql', import.meta.url), 'utf8'));
    const user = (await db.query('INSERT INTO users(full_name,email,password_hash) VALUES($1,$2,$3) RETURNING id', ['Test Owner', 'owner@example.test', await bcrypt.hash('integration-password', 10)])).rows[0];
    const app = createApplication({ db, config, ai, limits: false });
    const login = await inject(app, { path: '/api/v1/auth/login', method: 'POST', body: { email: 'OWNER@example.test', password: 'integration-password' } });
    assert.equal(login.status, 200, JSON.stringify(login.json));
    const authorization = `Bearer ${login.json.data.access_token}`;
    const request = (path, options = {}) => inject(app, { path: `/api/v1${path}`, ...options, headers: { Authorization: authorization, ...options.headers } });
    const products = (await request('/products')).json.data;
    const sale = { product_id: products[0].id, sale_date: '2026-01-01', quantity_sold: 3, total_amount: '1000.05', quantity_produced: 5 };
    let saleId;
    await t.test('DS import persists aggregation and zero provenance; duplicate re-import is atomic', async () => {
      const csv = Buffer.from('tanggal_transaksi,nama_produk,kategori_order,jumlah_terjual,total_harga\n2024-06-01,Banana Strudel Choco,Reguler,2,100.15\n2024-06-01,Banana Strudel Cheese,Reguler,1,50.10\n2024-06-01,October Duo,Promo/Hampers,1,200');
      const uploaded = await request('/sales/imports', { method: 'POST', ...multipart(csv) });
      assert.equal(uploaded.status, 201, JSON.stringify(uploaded.json));
      assert.equal(uploaded.json.data.inserted_rows, 3);
      assert.equal(uploaded.json.data.inferred_zero_rows, 2);
      const rows = (await request('/sales?date_from=2024-06-01&date_to=2024-06-01')).json.data;
      const strudel = rows.find(r => r.product_name === 'Banana Strudel');
      assert.equal(strudel.quantity_sold, 3);
      assert.equal(strudel.total_amount, '150.25');
      assert.equal(strudel.is_inferred_zero, false);
      const assumed = rows.find(r => r.is_inferred_zero);
      assert.equal(assumed.quantity_produced, null);
      assert.equal(assumed.waste_quantity, null);
      const summary = (await request('/dashboard/summary?date_from=2024-06-01&date_to=2024-06-01')).json.data;
      assert.equal(summary.inferred_zero_entries, 2);
      assert.equal(summary.observed_entries, 1);
      assert.equal(summary.completeness_percent, '33.33');
      const runId = randomUUID();
      await db.query(`INSERT INTO prediction_runs(id,requested_by,request_key,target_date,history_start_date,history_end_date,input_snapshot,status,model_version,recommendation_rule_version,explanation,explanation_source,completed_at)
        VALUES($1,$2,$3,'2024-06-01','2024-05-01','2024-05-31','{}','succeeded','test','test','test','fallback','2024-05-31T10:00:00Z')`, [runId, user.id, randomUUID()]);
      await db.query('INSERT INTO prediction_items(prediction_run_id,product_id,product_name_snapshot,predicted_demand,recommended_quantity) VALUES($1,$2,$3,2,2)', [runId, assumed.product_id, assumed.product_name]);
      const evaluation = (await db.query('SELECT actual_quantity,absolute_error FROM v_prediction_evaluation WHERE prediction_run_id=$1', [runId])).rows[0];
      assert.deepEqual(evaluation, { actual_quantity: null, absolute_error: null });
      await assert.rejects(db.query('UPDATE daily_sales SET quantity_sold=1 WHERE id=$1', [assumed.id]), e => e.code === '23514');
      const duplicate = await request('/sales/imports', { method: 'POST', ...multipart(csv) });
      assert.equal(duplicate.status, 400);
      assert.equal(duplicate.json.error.details[0].code, 'DUPLICATE_SALE');
      const reviewed = await request(`/sales/${assumed.id}`, { method: 'PATCH', body: { quantity_sold: 1, total_amount: '50.00' } });
      assert.equal(reviewed.status, 200, JSON.stringify(reviewed.json));
      assert.equal(reviewed.json.data.is_inferred_zero, false);
      assert.equal((await db.query('SELECT actual_quantity FROM v_prediction_evaluation WHERE prediction_run_id=$1', [runId])).rows[0].actual_quantity, 1);
      assert.equal((await db.query('SELECT count(*) FROM daily_sales')).rows[0].count, '3');
      const updated = (await request('/dashboard/last-update')).json.data;
      assert.deepEqual(updated.available_period, { from: '2024-06-01', to: '2024-06-01' });
      await db.query('DELETE FROM prediction_items WHERE prediction_run_id=$1', [runId]);
      await db.query('DELETE FROM prediction_runs WHERE id=$1', [runId]);
      await db.query("DELETE FROM daily_sales WHERE sale_date='2024-06-01'");
    });
    await t.test('historical sales persist null production, support PATCH and preserve accurate dashboard coverage', async () => {
      const input = { product_id: products[0].id, sale_date: '2025-12-01', quantity_sold: 3, total_amount: '100.05' };
      const created = await request('/sales', { method: 'POST', body: input });
      assert.equal(created.status, 201, JSON.stringify(created.json));
      const path = `/sales/${created.json.data.id}`;
      assert.equal(created.json.data.quantity_produced, null); assert.equal(created.json.data.waste_quantity, null);
      assert.equal((await request('/sales', { method: 'POST', body: input })).status, 409);
      const changed = await request(path, { method: 'PATCH', body: { quantity_produced: 5 } });
      assert.equal(changed.json.data.waste_quantity, 2);
      assert.equal((await request(path, { method: 'PATCH', body: { quantity_produced: -1 } })).status, 400);
      await assert.rejects(db.query('UPDATE daily_sales SET quantity_produced=-1 WHERE id=$1', [created.json.data.id]), (e) => e.code === '23514');
      await assert.rejects(db.query('UPDATE daily_sales SET quantity_produced=2 WHERE id=$1', [created.json.data.id]), (e) => e.code === '23514');
      const cleared = await request(path, { method: 'PATCH', body: { quantity_produced: null } });
      assert.equal(cleared.json.data.waste_quantity, null);
      const csv = Buffer.from(`${HEADERS.join(',')}\n2025-12-02,${products[0].name},3,100.10,\n2025-12-03,${products[0].name},3,100.10,5`);
      assert.equal((await request('/sales/imports', { method: 'POST', ...multipart(csv) })).status, 201);
      const xlsx = makeWorkbook([{ name: 'Penjualan', rows: [HEADERS, ['2025-12-04', products[0].name, 0, '0.00']] }]);
      assert.equal((await request('/sales/imports', { method: 'POST', ...multipart(xlsx, 'history.xlsx') })).status, 201);
      const filter = '?date_from=2025-12-01&date_to=2025-12-04';
      const summary = (await request(`/dashboard/summary${filter}`)).json.data;
      assert.equal(summary.total_sold, 9); assert.equal(summary.total_revenue, '300.25');
      assert.equal(summary.total_produced, null); assert.equal(summary.total_waste, null);
      assert.equal(summary.production_recorded_entries, 1); assert.equal(summary.production_missing_entries, 3);
      assert.equal(summary.production_completeness_percent, '25.00');
      const waste = (await request(`/dashboard/waste${filter}`)).json.data.points;
      assert.equal(waste[0].total_waste, null); assert.equal(waste[2].total_waste, 2);
      const top = (await request(`/dashboard/top-products${filter}`)).json.data[0];
      assert.equal(top.waste_rate_percent, null); assert.equal(top.production_missing_entries, 3);
      // Clean this fixture so the pre-existing count/total assertions stay meaningful.
      await db.query("DELETE FROM daily_sales WHERE sale_date BETWEEN '2025-12-01' AND '2025-12-04'");
    });
    await t.test('manual sales decimal, generated waste, duplicate and merged PATCH', async () => {
      const created = await request('/sales', { method: 'POST', body: sale }); assert.equal(created.status, 201, JSON.stringify(created.json)); saleId = created.json.data.id;
      assert.equal(created.json.data.total_amount, '1000.05'); assert.equal(created.json.data.waste_quantity, 2);
      const duplicate = await request('/sales', { method: 'POST', body: sale }); assert.equal(duplicate.status, 409); assert.equal(duplicate.json.error.details[0].existing_id, saleId);
      assert.equal((await request(`/sales/${saleId}`, { method: 'PATCH', body: { quantity_produced: 2 } })).status, 400);
      const changed = await request(`/sales/${saleId}`, { method: 'PATCH', body: { quantity_produced: 6 } }); assert.equal(changed.json.data.waste_quantity, 3);
      assert.equal((await request('/sales?limit=1')).json.meta.total, 1);
    });
    await t.test('CSV all-or-none rollback with row details', async () => {
      const csv = Buffer.from(`${HEADERS.join(',')}\n2026-01-02,${products[0].name},3,100,5\n2026-01-03,${products[1].name},7,100,5`);
      const result = await request('/sales/imports', { method: 'POST', ...multipart(csv) }); assert.equal(result.status, 400, JSON.stringify(result.json));
      assert.equal(Number((await db.query('SELECT count(*) FROM daily_sales')).rows[0].count), 1);
      assert.equal(result.json.error.details[0].row, 3);
      assert.equal((await db.query(`SELECT count(*) FROM ${schema}_archive.sales_imports`)).rows[0].count, '0');
    });
    await t.test('XLSX imports and duplicate CSV produce the same normalized rows', async () => {
      const xlsx = makeWorkbook([{ name: 'Penjualan', rows: [HEADERS, ['2026-01-02', products[1].name, 3, '100.10', 4]] }]);
      const result = await request('/sales/imports', { method: 'POST', ...multipart(xlsx, 'sales.xlsx') }); assert.equal(result.status, 201, JSON.stringify(result.json));
      const duplicate = await request('/sales/imports', { method: 'POST', ...multipart(xlsx, 'sales.xlsx') }); assert.equal(duplicate.status, 400); assert.equal(duplicate.json.error.details[0].code, 'DUPLICATE_SALE');
    });
    await t.test('database rejects negative quantities, wrong FK and immutable generated waste', async () => {
      await assert.rejects(db.query('UPDATE daily_sales SET quantity_sold=-1 WHERE id=$1', [saleId]), (e) => e.code === '23514');
      await assert.rejects(db.query('UPDATE daily_sales SET product_id=$1 WHERE id=$2', [randomUUID(), saleId]), (e) => e.code === '23503');
      await assert.rejects(db.query('UPDATE daily_sales SET waste_quantity=9 WHERE id=$1', [saleId]), (e) => e.code === '428C9');
    });
    await t.test('dashboard gaps, waste denominator zero and synthetic exclusion', async () => {
      const trend = await request('/dashboard/sales-trend?date_from=2026-01-01&date_to=2026-01-02'); assert.equal(trend.json.data.series[0].points[1].quantity_sold, null);
      await db.query("INSERT INTO daily_sales(product_id,sale_date,quantity_sold,total_amount,quantity_produced,created_by,data_origin) VALUES($1,'2026-01-04',999,999,999,$2,'synthetic')", [products[0].id, user.id]);
      const summary = await request('/dashboard/summary?date_from=2026-01-01&date_to=2026-01-04'); assert.equal(summary.json.data.total_revenue, '1100.15'); assert.equal(summary.json.data.recorded_entries, 2);
      assert.equal((await request('/dashboard/waste?date_from=2026-01-04&date_to=2026-01-04')).json.data.points[0].total_waste, null);
    });
    await t.test('minimum history rejects before AE; seed isolated actual-shaped test fixtures', async () => {
      assert.equal((await request('/predictions', { method: 'POST' })).json.error.code, 'INSUFFICIENT_HISTORY'); assert.equal(state.calls, 0);
      for (const p of products) for (let day = 0; day < 14; day++) await db.query("INSERT INTO daily_sales(product_id,sale_date,quantity_sold,total_amount,quantity_produced,created_by) VALUES($1,$2,4,'100.25',NULL,$3)", [p.id, addDays(today(), -day), user.id]);
    });
    let successful;
    await t.test('forecast snapshots, fallback, decimal strings and idempotent history', async () => {
      state.failExplanation = true; const key = randomUUID();
      successful = await request('/predictions', { method: 'POST', headers: { 'Idempotency-Key': key } }); assert.equal(successful.status, 201, JSON.stringify(successful.json));
      assert.equal(successful.json.data.items.length, 3); assert.equal(successful.json.data.items[0].predicted_demand, '4.000'); assert.equal(successful.json.data.explanation.source, 'fallback');
      const snapshot = (await db.query('SELECT input_snapshot FROM prediction_runs WHERE id=$1', [successful.json.data.id])).rows[0].input_snapshot; assert.equal(snapshot.history.length, 42); assert.equal(snapshot.history[0].total_amount, '100.25');
      assert.ok(snapshot.history.every((r) => r.quantity_produced === null && r.waste_quantity === null));
      const calls = state.calls; assert.equal((await request('/predictions', { method: 'POST', headers: { 'Idempotency-Key': key } })).status, 200);
      await request(`/predictions/${successful.json.data.id}`); await request('/predictions'); assert.equal(state.calls, calls);
      state.failExplanation = false;
    });
    await t.test('failed forecasts are retained and stale processing is recovered', async () => {
      state.failForecast = true; const failed = await request('/predictions', { method: 'POST' }); assert.equal(failed.status, 503);
      const detail = await request(`/predictions/${failed.json.meta.prediction_run_id}`); assert.equal(detail.json.data.status, 'failed'); assert.deepEqual(detail.json.data.items, []); state.failForecast = false;
      const stale = (await db.query("INSERT INTO prediction_runs(requested_by,request_key,target_date,history_start_date,history_end_date,input_snapshot,created_at) VALUES($1,$2,$3,$4,$4,'{}',now()-interval '3 minutes') RETURNING id", [user.id, randomUUID(), addDays(today(), 1), today()])).rows[0];
      const recovered = await request(`/predictions/${stale.id}`); assert.equal(recovered.json.data.error_code, 'PROCESSING_TIMEOUT');
    });
    await t.test('concurrent prediction is rejected by the processing uniqueness constraint', async () => {
      let release; state.pause = new Promise((resolve) => { release = resolve; });
      const before = state.calls; const first = request('/predictions', { method: 'POST' });
      try {
        for (let i = 0; state.calls === before && i < 100; i++) await new Promise((resolve) => setTimeout(resolve, 10));
        assert.ok(state.calls > before, 'first request reached AE');
        const second = await request('/predictions', { method: 'POST' }); assert.equal(second.status, 409); assert.ok(second.json.meta.prediction_run_id);
      } finally { release(); state.pause = null; }
      assert.equal((await first).status, 201);
    });
    await t.test('evaluation keeps missing actual null, excludes zero actual from MAPE', async () => {
      const target = '2026-02-01';
      const run = (await db.query("INSERT INTO prediction_runs(requested_by,request_key,target_date,history_start_date,history_end_date,input_snapshot,status,model_version,recommendation_rule_version,explanation,explanation_source,created_at,completed_at) VALUES($1,$2,$3,'2026-01-01','2026-01-31','{}','succeeded','test','test','test','fallback','2026-01-31T10:00:00+08:00','2026-01-31T10:01:00+08:00') RETURNING id", [user.id, randomUUID(), target])).rows[0];
      for (const p of products) await db.query('INSERT INTO prediction_items(prediction_run_id,product_id,product_name_snapshot,predicted_demand,recommended_quantity) VALUES($1,$2,$3,5.5,6)', [run.id, p.id, p.name]);
      await db.query("INSERT INTO daily_sales(product_id,sale_date,quantity_sold,total_amount,quantity_produced,created_by) VALUES($1,$2,0,0,NULL,$3)", [products[0].id, target, user.id]);
      const result = await request(`/dashboard/prediction-evaluation?date_from=${target}&date_to=${target}`); assert.equal(result.status, 200, JSON.stringify(result.json));
      assert.equal(result.json.data.metrics.mae, '5.500'); assert.equal(result.json.data.metrics.mape_percent, null); assert.equal(result.json.data.metrics.mae_sample_count, 1); assert.equal(result.json.data.metrics.mape_sample_count, 0); assert.equal(result.json.data.rows.filter((r) => r.actual_sold === null).length, 2);
    });
    await t.test('all dashboard endpoints run and sales DELETE returns 204', async () => {
      for (const endpoint of ['summary', 'sales-trend', 'waste', 'top-products', 'prediction-evaluation', 'insights', 'last-update']) assert.equal((await request(`/dashboard/${endpoint}`)).status, 200, endpoint);
      assert.equal((await request(`/sales/${saleId}`, { method: 'DELETE' })).status, 204); assert.equal((await request(`/sales/${saleId}`)).status, 404);
    });
  } finally {
    await db.end(); await admin.query(`DROP SCHEMA ${schema}_archive CASCADE; DROP SCHEMA ${schema} CASCADE`); await admin.end();
  }
});
