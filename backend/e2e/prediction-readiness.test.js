import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { today, addDays } from '../src/api/core.js';
import { startHarness } from './harness.js';

test('prediction readiness over HTTP uses actual history without AE or prediction mutations', { timeout: 90000 }, async (t) => {
  const { db, mock, base, email, password } = await startHarness(t);
  let token, owner, products;
  const end = today('Asia/Makassar'), start = addDays(end, -55), target = addDays(end, 1);
  async function request(path, { method = 'GET', body, authorization = token ? `Bearer ${token}` : '' } = {}, status = 200) {
    const response = await fetch(`${base}${path}`, { method, redirect: 'error', signal: AbortSignal.timeout(10000),
      headers: { Authorization: authorization, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined });
    assert.equal(response.status, status, `${method} ${path}`);
    const json = await response.json(); assert.equal(json.success, status < 400);
    assert.equal(json.meta.request_id, response.headers.get('x-request-id'));
    return json;
  }
  const readiness = async () => (await request('/predictions/readiness')).data;
  const insertSale = (id, date, origin = 'actual', produced = null) => db.query(
    'INSERT INTO daily_sales(product_id,sale_date,quantity_sold,total_amount,quantity_produced,data_origin,created_by) VALUES($1,$2,0,0,$3,$4,$5)',
    [id, date, produced, origin, owner]);

  await t.test('authentication, strict query validation and empty history', async () => {
    await request('/predictions/readiness', {}, 401);
    await request('/predictions/readiness', { authorization: 'Bearer invalid' }, 401);
    const login = await request('/auth/login', { method: 'POST', body: { email, password } });
    token = login.data.access_token; owner = login.data.user.id;
    products = (await request('/products')).data;
    await request('/predictions/readiness?target_date=2026-01-01', {}, 400);
    const report = await readiness();
    assert.equal(report.data_ready, false); assert.equal(report.blocking_code, 'INSUFFICIENT_HISTORY');
    assert.equal(report.target_date, target); assert.equal(report.timezone, 'Asia/Makassar');
    assert.deepEqual(report.history_window, { start_date: start, end_date: end, missing_dates: 'omitted' });
    assert.equal(report.products.length, 3);
    for (const p of report.products) {
      assert.equal(p.recorded_days, 0); assert.equal(p.missing_days, 14); assert.equal(p.latest_sale_date, null);
    }
  });

  await t.test('excludes old, future and synthetic sales; agrees with POST rejection per product', async () => {
    for (const p of products) {
      for (let i = 0; i < 13; i++) await insertSale(p.id, addDays(end, -i * 2), 'actual', i === 0 ? 0 : null);
      await insertSale(p.id, addDays(start, -1));
      await insertSale(p.id, target);
      await insertSale(p.id, addDays(end, -30), 'synthetic');
    }
    await insertSale(products[0].id, start);
    const report = await readiness();
    assert.equal(report.data_ready, false);
    assert.deepEqual(report.products.map((p) => p.recorded_days), [14, 13, 13]);
    assert.deepEqual(report.products.map((p) => p.missing_days), [0, 1, 1]);
    const rejected = await request('/predictions', { method: 'POST' }, 400);
    assert.equal(rejected.error.code, report.blocking_code);
    assert.deepEqual(rejected.error.details, report.products.filter((p) => !p.data_ready)
      .map(({ product_id, product_name, recorded_days, required_days }) => ({ product_id, product_name, recorded_days, required_days })));
    assert.equal((await db.query('SELECT count(*) AS n FROM prediction_runs')).rows[0].n, '0');
  });

  await t.test('14 recorded days with gaps and null production are sufficient; known zero is counted', async () => {
    for (const p of products.slice(1)) await insertSale(p.id, start);
    const report = await readiness();
    assert.equal(report.data_ready, true); assert.equal(report.blocking_code, null);
    for (const p of report.products) {
      assert.equal(p.data_ready, true); assert.equal(p.recorded_days, 14); assert.equal(p.missing_days, 0);
      assert.equal(p.latest_sale_date, end); assert.equal(p.production_recorded_days, 1); assert.equal(p.production_missing_days, 13);
    }
  });

  await t.test('enough rows but an incomplete product/date panel is rejected without calling AE', async () => {
    const date = addDays(end, -1);
    await insertSale(products[0].id, date);
    const report = await readiness();
    assert.equal(report.blocking_code, 'INCOMPLETE_HISTORY');
    assert.equal(report.missing_entries_count, 2);
    const rejected = await request('/predictions', { method: 'POST' }, 400);
    assert.equal(rejected.error.code, 'INCOMPLETE_HISTORY');
    assert.deepEqual(rejected.error.details, report.missing_entries);
    assert.equal(rejected.meta.missing_entries_count, 2);
    assert.equal(mock.state.calls.predict, 0);
    await db.query('DELETE FROM daily_sales WHERE product_id=$1 AND sale_date=$2', [products[0].id, date]);
  });

  await t.test('inactive products are excluded; no active products is a 200 diagnostic and 400 on POST', async () => {
    await db.query('UPDATE products SET is_active=false WHERE id=$1', [products[0].id]);
    const report = await readiness(); assert.equal(report.products.length, 2); assert.equal(report.data_ready, true);
    await db.query('UPDATE products SET is_active=false');
    const empty = await readiness();
    assert.deepEqual(empty.products, []); assert.equal(empty.data_ready, false); assert.equal(empty.blocking_code, 'NO_ACTIVE_PRODUCTS');
    assert.equal((await request('/predictions', { method: 'POST' }, 400)).error.code, empty.blocking_code);
    await db.query('UPDATE products SET is_active=true');
  });

  await t.test('repeated readiness leaves stale processing runs untouched and never calls AE', async () => {
    const id = randomUUID();
    await db.query(`INSERT INTO prediction_runs(id,requested_by,request_key,target_date,history_start_date,history_end_date,input_snapshot,created_at)
      VALUES($1,$2,$3,$4,$5,$6,'{}',now()-interval '10 minutes')`, [id, owner, randomUUID(), target, start, end]);
    const before = (await db.query('SELECT * FROM prediction_runs ORDER BY id')).rows;
    assert.equal((await readiness()).data_ready, true);
    assert.equal((await readiness()).data_ready, true);
    assert.deepEqual((await db.query('SELECT * FROM prediction_runs ORDER BY id')).rows, before);
    assert.equal((await db.query('SELECT count(*) AS n FROM prediction_items')).rows[0].n, '0');
    assert.equal(mock.state.requests.length, 0);
    assert.deepEqual(mock.state.calls, { predict: 0, explain: 0, chat: 0 });
  });
});
