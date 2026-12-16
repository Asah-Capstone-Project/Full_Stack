import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { today, addDays } from '../src/api/core.js';
import { HEADERS } from '../src/api/imports.js';
import { makeWorkbook } from '../src/api/xlsx.js';
import { localAdminUrl, startHarness } from './harness.js';

test('E2E refuses remote databases and URL options that can override the host', () => {
  for (const url of ['postgresql://example.neon.tech/neondb', 'postgresql://localhost/postgres?host=remote.example', 'https://localhost/postgres']) {
    assert.throws(() => localAdminUrl(url));
  }
  assert.equal(localAdminUrl('postgresql://localhost:5432/postgres').hostname, 'localhost');
});

test('HTTP E2E: real backend process, PostgreSQL, and mock AE server', { timeout: 90000 }, async (t) => {
  const { db, mock, base, email, password, teamEmail, teamPassword, startup } = await startHarness(t);
  const businessDate = today('Asia/Makassar');
  const saleDate = addDays(businessDate, -1);
  const range = (date) => `date_from=${date}&date_to=${date}`;
  let token, products, sale, successful;
  async function request(path, { method = 'GET', body, form, headers = {}, anonymous = false } = {}, status = 200) {
    const response = await fetch(`${base}${path}`, {
      method, redirect: 'error', signal: AbortSignal.timeout(10000),
      headers: { ...(!anonymous && token ? { Authorization: `Bearer ${token}` } : {}), ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...headers },
      body: form ?? (body !== undefined ? JSON.stringify(body) : undefined),
    });
    assert.equal(response.status, status, `${method} ${path}`);
    if (status === 204) { assert.equal(await response.text(), ''); return null; }
    const json = await response.json();
    assert.equal(json.success, status < 400);
    assert.equal(response.headers.get('x-request-id'), json.meta.request_id);
    assert.match(json.meta.request_id, /^req_/);
    return json;
  }
  const upload = (name, contents) => {
    const form = new FormData(); form.append('file', new Blob([contents]), name); return form;
  };
  const csv = (rows) => [HEADERS.join(','), ...rows.map((row) => row.join(','))].join('\n');
  async function failedRun(response, code) {
    assert.equal(response.error.code, code);
    const result = await request(`/predictions/${response.meta.prediction_run_id}`);
    assert.equal(result.data.status, 'failed'); assert.equal(result.data.error_code, code);
    assert.deepEqual(result.data.items, []);
  }

  await t.test('clean migrations, startup, authentication, CORS and products', async () => {
    const migrations = (await db.query('SELECT name FROM pgmigrations ORDER BY id')).rows;
    assert.equal(migrations.length, 9); assert.equal(migrations.at(-1).name, '1765843200008_status-laku');
    assert.match(startup, /v1\.5 running/);
    assert.equal((await request('/health')).data.version, '1.5.0');
    assert.equal((await request('/products', { anonymous: true }, 401)).error.code, 'UNAUTHORIZED');
    const login = await request('/auth/login', { method: 'POST', body: { email, password }, anonymous: true });
    assert.equal(login.data.expires_in, 3600); token = login.data.access_token;
    assert.equal((await request('/auth/me')).data.email, email);
    const preflight = await fetch(`${base}/sales`, { method: 'OPTIONS', headers: { Origin: 'http://localhost:5173', 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'authorization,content-type' }, signal: AbortSignal.timeout(5000) });
    assert.equal(preflight.status, 204); assert.equal(preflight.headers.get('access-control-allow-origin'), 'http://localhost:5173');
    await preflight.text();
    products = (await request('/products')).data; assert.equal(products.length, 3);
    assert.deepEqual(products.map((p) => p.id).sort(), ['11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222', '33333333-3333-4333-8333-333333333333']);
  });

  await t.test('akun tim penguji dari seed dapat masuk dengan hak yang sama', async () => {
    const team = await request('/auth/login', { method: 'POST', body: { email: teamEmail, password: teamPassword }, anonymous: true });
    const me = await request('/auth/me', { headers: { Authorization: `Bearer ${team.data.access_token}` } });
    assert.equal(me.data.email, teamEmail); assert.equal(me.data.is_active, true);
    assert.equal((await request('/products', { headers: { Authorization: `Bearer ${team.data.access_token}` } })).data.length, 3);
    assert.equal((await db.query('SELECT count(*)::int AS n FROM users')).rows[0].n, 2);
  });

  await t.test('manual sale keeps unknown production, decimal money and duplicate protection', async () => {
    const input = { product_id: products[0].id, sale_date: saleDate, quantity_sold: 4, total_amount: '100.25' };
    sale = (await request('/sales', { method: 'POST', body: input }, 201)).data;
    assert.equal(sale.quantity_produced, null); assert.equal(sale.waste_quantity, null); assert.equal(sale.total_amount, '100.25');
    assert.equal((await request(`/sales/${sale.id}`)).data.quantity_produced, null);
    const duplicate = await request('/sales', { method: 'POST', body: input }, 409);
    assert.equal(duplicate.error.code, 'DUPLICATE_SALE');
    assert.equal((await request(`/sales?${range(saleDate)}`)).meta.total, 1);
    const d = (await request(`/dashboard/summary?${range(saleDate)}`)).data;
    assert.equal(d.total_revenue, '100.25'); assert.equal(d.total_sold, 4);
    assert.equal(d.total_produced, null); assert.equal(d.total_waste, null); assert.equal(d.production_missing_entries, 1);
  });

  await t.test('PATCH fills, preserves and clears production; invalid merged values do not persist', async () => {
    const filled = (await request(`/sales/${sale.id}`, { method: 'PATCH', body: { quantity_produced: 6 } })).data;
    assert.equal(filled.waste_quantity, 2);
    const d = (await request(`/dashboard/summary?${range(saleDate)}`)).data;
    assert.equal(d.total_produced, 6); assert.equal(d.total_waste, 2); assert.equal(d.production_completeness_percent, '100.00');
    const preserved = (await request(`/sales/${sale.id}`, { method: 'PATCH', body: { total_amount: '101.50' } })).data;
    assert.equal(preserved.quantity_produced, 6);
    const invalid = await request(`/sales/${sale.id}`, { method: 'PATCH', body: { quantity_produced: 3 } }, 400);
    assert.ok(invalid.error.details.some((d) => d.code === 'SOLD_EXCEEDS_PRODUCED'));
    assert.equal((await request(`/sales/${sale.id}`)).data.quantity_produced, 6);
    const cleared = (await request(`/sales/${sale.id}`, { method: 'PATCH', body: { quantity_produced: null } })).data;
    assert.equal(cleared.quantity_produced, null); assert.equal(cleared.waste_quantity, null);
  });

  await t.test('mixed-validity multipart CSV rolls back rows and reports invalid row', async () => {
    const contents = csv([[saleDate, products[1].name, 2, '20.25', ''], [saleDate, products[2].name, 5, '50', 2]]);
    const r = await request('/sales/imports', { method: 'POST', form: upload('e2e-invalid.csv', contents) }, 400);
    assert.equal(r.error.code, 'IMPORT_VALIDATION_FAILED'); assert.equal(r.error.details[0].row, 3);
    assert.equal((await request(`/sales?${range(saleDate)}`)).meta.total, 1);
    assert.equal((await db.query('SELECT count(*) FROM daily_sales WHERE import_id=$1', [r.meta.import_id])).rows[0].count, '0');
  });

  await t.test('valid CSV and XLSX preserve blank production and known zero over multipart HTTP', async () => {
    const r = await request('/sales/imports', { method: 'POST', form: upload('e2e-valid.csv', csv([[saleDate, products[1].name, 2, '20.25', '']])) }, 201);
    assert.equal(r.data.inserted_rows, 1);
    const xlsx = await makeWorkbook([{ name: 'Penjualan', rows: [HEADERS, [saleDate, products[2].name, 0, '0.00', 0]] }]);
    assert.equal((await request('/sales/imports', { method: 'POST', form: upload('e2e-valid.xlsx', xlsx) }, 201)).data.inserted_rows, 1);
    const blank = await makeWorkbook([{ name: 'Penjualan', rows: [HEADERS, [addDays(saleDate, -1), products[2].name, 3, '30.50']] }]);
    await request('/sales/imports', { method: 'POST', form: upload('e2e-blank-production.xlsx', blank) }, 201);
    const rows = (await request(`/sales?${range(saleDate)}`)).data;
    assert.equal(rows.find((r) => r.product_id === products[1].id).quantity_produced, null);
    assert.equal(rows.find((r) => r.product_id === products[2].id).quantity_produced, 0);
    const d = (await request(`/dashboard/summary?${range(saleDate)}`)).data;
    assert.equal(d.recorded_entries, 3); assert.equal(d.production_recorded_entries, 1); assert.equal(d.production_missing_entries, 2);
    assert.equal(d.total_produced, null); assert.equal(d.total_waste, null);
    const repeated = await request('/sales/imports', { method: 'POST', form: upload('e2e-repeat.csv', csv([[saleDate, products[1].name, 2, '20.25', '']])) }, 400);
    assert.ok(repeated.error.details.some((d) => d.code === 'DUPLICATE_SALE'));
  });

  await t.test('insufficient history is rejected before any HTTP call to AE', async () => {
    const r = await request('/predictions', { method: 'POST' }, 400);
    assert.equal(r.error.code, 'INSUFFICIENT_HISTORY'); assert.equal(mock.state.calls.predict, 0);
    assert.equal((await db.query('SELECT count(*)::int AS n FROM prediction_runs')).rows[0].n, 0);
  });

  await t.test('prepare 14 recorded days per product through HTTP imports', async () => {
    const existing = new Set((await db.query('SELECT product_id,sale_date::text FROM daily_sales')).rows.map((r) => `${r.product_id}:${r.sale_date}`));
    const rows = [];
    for (let offset = 1; offset <= 14; offset++) for (const product of products) {
      const date = addDays(businessDate, -offset);
      if (!existing.has(`${product.id}:${date}`)) rows.push([date, product.name, 4, '100.25', '']);
    }
    const r = await request('/sales/imports', { method: 'POST', form: upload('e2e-history.csv', csv(rows)) }, 201);
    assert.equal(r.data.inserted_rows, rows.length);
    // Test-only fixtures use the actual code path inside this disposable database.
    // A separately labelled synthetic row must never enter operational aggregates/AE.
    await db.query("INSERT INTO daily_sales(product_id,sale_date,quantity_sold,total_amount,quantity_produced,data_origin,created_by) SELECT $1,$2,999,999,999,'synthetic',id FROM users LIMIT 1", [products[0].id, addDays(businessDate, -15)]);
    const d = (await request(`/dashboard/summary?date_from=${addDays(businessDate, -15)}&date_to=${businessDate}`)).data;
    assert.equal(d.recorded_entries, 42);
  });

  await t.test('forecast crosses HTTP with API key, request ID, null history and persisted snapshot', async () => {
    const key = randomUUID();
    const r = await request('/predictions', { method: 'POST', headers: { 'Idempotency-Key': key } }, 201);
    successful = r.data;
    assert.equal(successful.status, 'succeeded'); assert.equal(successful.items.length, 3);
    assert.equal(successful.explanation.source, 'ai'); assert.match(successful.explanation.text, /^\[SIMULASI\]/);
    assert.equal(successful.target_date, addDays(businessDate, 1));
    assert.ok(successful.items.every((i) => typeof i.predicted_demand === 'string' && Number.isInteger(i.recommended_quantity)));
    assert.ok(successful.items.every((i) => typeof i.peluang_laku === 'string' && ['laku', 'preorder'].includes(i.status_laku)));
    const forecast = mock.state.requests.findLast((r) => r.path === '/v1/forecast');
    assert.equal(forecast.requestId, r.meta.request_id); assert.equal(forecast.body.history.length, 42);
    assert.ok(forecast.body.history.some((h) => h.quantity_produced === null && h.waste_quantity === null));
    assert.ok(forecast.body.history.every((h) => h.quantity_sold !== 999));
    const snapshot = (await db.query('SELECT input_snapshot FROM prediction_runs WHERE id=$1', [successful.id])).rows[0].input_snapshot;
    assert.deepEqual(snapshot, forecast.body);
    const explanation = mock.state.requests.findLast((r) => r.path === '/v1/explanations');
    assert.ok(explanation.body.context.recent_7_days.every((r) => r.avg_waste === null));
    const before = { ...mock.state.calls };
    const replay = await request('/predictions', { method: 'POST', headers: { 'Idempotency-Key': key } });
    assert.equal(replay.data.id, successful.id); assert.deepEqual(mock.state.calls, before);
    assert.equal((await request(`/predictions/${successful.id}`)).data.id, successful.id);
    assert.ok((await request('/predictions')).data.some((r) => r.id === successful.id));
  });

  await t.test('explanation failure uses fallback without retrying explanation', async () => {
    mock.state.failExplain = true; const before = mock.state.calls.explain;
    try {
      const r = await request('/predictions', { method: 'POST' }, 201);
      assert.equal(r.data.explanation.source, 'fallback'); assert.equal(r.data.explanation.error_code, 'EXPLANATION_UNAVAILABLE');
      assert.match(r.data.explanation.text, /Data produksi belum lengkap/);
      assert.equal(mock.state.calls.explain - before, 1);
    } finally { mock.state.failExplain = false; }
  });

  await t.test('forecast HTTP 503 retries once and persists failed run without items', async () => {
    mock.state.failPredict = true; const before = mock.state.calls.predict;
    try {
      await failedRun(await request('/predictions', { method: 'POST' }, 503), 'AI_UNAVAILABLE');
      assert.equal(mock.state.calls.predict - before, 2);
    } finally { mock.state.failPredict = false; }
  });

  await t.test('malformed forecast is rejected with 502 without retry', async () => {
    mock.state.badForecast = true; const before = mock.state.calls.predict;
    try {
      await failedRun(await request('/predictions', { method: 'POST' }, 502), 'AI_BAD_RESPONSE');
      assert.equal(mock.state.calls.predict - before, 1);
    } finally { mock.state.badForecast = false; }
  });

  await t.test('slow AE is aborted, retried once, and recorded as timeout', async () => {
    mock.state.forecastDelayMs = 800; const before = mock.state.calls.predict;
    try {
      await failedRun(await request('/predictions', { method: 'POST' }, 504), 'AI_TIMEOUT');
      assert.equal(mock.state.calls.predict - before, 2);
    } finally { mock.state.forecastDelayMs = 0; }
  });

  await t.test('evaluation reads historical fixture and actual HTTP sales without inventing missing values', async () => {
    const target = addDays(businessDate, -20), history = addDays(target, -1);
    // Tomorrow's forecast cannot be evaluated today. Seed a clearly labelled historical
    // forecast fixture only in the disposable DB; its actual sales still go through HTTP.
    const fixture = (await db.query(`INSERT INTO prediction_runs(requested_by,request_key,target_date,history_start_date,history_end_date,input_snapshot,status,model_version,recommendation_rule_version,explanation,explanation_source,created_at,completed_at)
      SELECT id,$1,$2,$3,$3,'{}','succeeded','e2e-fixture','e2e-fixture','E2E historical fixture','fallback',$4,$4 FROM users LIMIT 1 RETURNING id`,
    [randomUUID(), target, history, `${history}T10:00:00+08:00`])).rows[0];
    for (const product of products) await db.query('INSERT INTO prediction_items(prediction_run_id,product_id,product_name_snapshot,predicted_demand,recommended_quantity) VALUES($1,$2,$3,5.5,6)', [fixture.id, product.id, product.name]);
    for (const [product, quantity] of [[products[0], 4], [products[1], 0]]) {
      await request('/sales', { method: 'POST', body: { product_id: product.id, sale_date: target, quantity_sold: quantity, total_amount: '0.00' } }, 201);
    }
    const d = (await request(`/dashboard/prediction-evaluation?${range(target)}`)).data;
    assert.equal(d.metrics.mae, '3.500'); assert.equal(d.metrics.mape_percent, '37.50');
    assert.equal(d.metrics.mae_sample_count, 2); assert.equal(d.metrics.mape_sample_count, 1); assert.equal(d.metrics.zero_actual_count, 1);
    assert.equal(d.rows.filter((r) => r.actual_sold === null).length, 1);
  });

  await t.test('chat over HTTP, empty DS findings and all dashboard routes', async () => {
    const r = await request('/assistant/chat', { method: 'POST', body: { message: 'Bagaimana input penjualan?', intent: 'system_guide' } });
    assert.equal(r.data.intent, 'system_guide'); assert.match(r.data.answer, /^\[SIMULASI\]/);
    for (const intent of ['sales', 'prediction']) {
      await request('/assistant/chat', { method: 'POST', body: { message: 'Tampilkan ringkasan data yang tersedia.', intent } });
      const sent = mock.state.requests.at(-1).body;
      assert.equal(sent.contract_version, '1');
      assert(sent.context.sales_summary.period);
      assert(sent.context.latest_prediction.items.length > 0);
      assert(sent.context.latest_prediction.model_version);
      assert(JSON.stringify(sent.context, null, 1).length <= 3500);
    }
    assert.equal((await request('/dashboard/insights')).data.dataset_version, null);
    for (const path of ['summary', 'sales-trend', 'waste', 'top-products', 'prediction-evaluation', 'insights', 'last-update']) await request(`/dashboard/${path}`);
  });

  await t.test('DELETE removes only the selected test sale', async () => {
    const before = (await request(`/sales?${range(saleDate)}`)).meta.total;
    await request(`/sales/${sale.id}`, { method: 'DELETE' }, 204);
    assert.equal((await request(`/sales/${sale.id}`, {}, 404)).error.code, 'NOT_FOUND');
    assert.equal((await request(`/sales?${range(saleDate)}`)).meta.total, before - 1);
    // Tests must not cross the business-day boundary while building history/forecast.
    assert.equal(today('Asia/Makassar'), businessDate, 'Tanggal WITA berganti saat tes berjalan; ulangi tes.');
  });
});
