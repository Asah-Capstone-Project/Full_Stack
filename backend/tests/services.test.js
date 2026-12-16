import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ApiError, today, addDays, formatTanggal } from '../src/api/core.js';
import { SalesService } from '../src/api/sales.js';
import { ImportsService, HEADERS } from '../src/api/imports.js';
import { makeWorkbook } from '../src/api/xlsx.js';
import { PredictionsService } from '../src/api/predictions.js';
import { DashboardService } from '../src/api/dashboard.js';
import createApplication from '../src/api/app.js';
import jwt from 'jsonwebtoken';
import { config, product, ownerId, inject, multipart } from './helpers.js';
const runId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const file = (rows) => ({ originalname: 'sales.csv', buffer: Buffer.from([HEADERS.join(','), ...rows].join('\n')) });
function importDb() {
  const state = { queries: [], staged: 0, committed: 0, log: null, existing: [], active: true, insertedValues: null };
  const db = { query: async (sql, values = []) => {
    state.queries.push(sql);
    if (sql.includes('sales_imports')) assert.fail('Importer tidak boleh menggunakan tabel log');
    if (sql.includes('SELECT id,name,is_active')) return { rows: [{ ...product, is_active: state.active }] };
    if (sql.includes('SELECT id,product_id,sale_date')) return { rows: state.existing };
    if (sql.startsWith('INSERT INTO daily_sales')) { state.staged = values[0].length; state.insertedValues = values; }
    if (sql === 'COMMIT') state.committed += state.staged;
    if (sql === 'ROLLBACK') state.staged = 0;
    return { rows: [], rowCount: 1 };
  }, connect: async () => ({ query: db.query, release() {} }) };
  return { db, state };
}
test('mixed-validity import rolls back all rows and returns physical row', async () => {
  const { db, state } = importDb(); const svc = new ImportsService(db, config);
  await assert.rejects(svc.upload(file(['2026-01-01,Banana Strudel,3,100.00,5', '2026-01-02,Banana Strudel,7,100,5']), ownerId), (e) => e.code === 'IMPORT_VALIDATION_FAILED' && Boolean(e.meta.import_id) && e.details[0].row === 3);
  assert.equal(state.committed, 0); assert.equal(state.log, null); assert.ok(state.queries.includes('ROLLBACK'));
  assert.equal(state.queries.some((q) => q.startsWith('INSERT INTO daily_sales')), false);
});
test('duplicate within file and existing database record return row details without writes', async () => {
  const { db, state } = importDb(); state.existing = [{ id: runId, product_id: product.id, sale_date: '2026-01-01' }];
  await assert.rejects(new ImportsService(db, config).upload(file(['2026-01-01,Banana Strudel,3,100,5', '2026-01-01,Banana Strudel,3,100,5']), ownerId), (e) => e.details.some((d) => d.code === 'DUPLICATE_IN_FILE' && d.row === 3) && e.details.some((d) => d.existing_id === runId));
  assert.equal(state.committed, 0);
});
test('valid CSV commits all rows once with normalized product names', async () => {
  const { db, state } = importDb(); const result = await new ImportsService(db, config).upload(file(['2026-01-01, banana strudel ,3,100.50,5', '2026-01-02,BANANA STRUDEL,0,0,0']), ownerId);
  assert.equal(result.inserted_rows, 2); assert.equal(state.committed, 2); assert.equal(state.log, null);
});
test('CSV blank production is null while explicit zero is preserved', async () => {
  const { db, state } = importDb();
  await new ImportsService(db, config).upload(file(['2026-01-01,Banana Strudel,3,100.50, ', '2026-01-02,Banana Strudel,0,0,0']), ownerId);
  assert.deepEqual(state.insertedValues[4], [null, 0]); assert.equal(state.committed, 2);
});
test('XLSX accepts omitted trailing production cells but still rejects missing required values', async () => {
  const { db, state } = importDb(); const svc = new ImportsService(db, config);
  const workbook = (rows) => ({ originalname: 'historical.xlsx', buffer: makeWorkbook([{ name: 'Penjualan', rows: [HEADERS, ...rows] }]) });
  await svc.upload(workbook([['2026-01-01', 'Banana Strudel', 3, '100.50']]), ownerId);
  assert.deepEqual(state.insertedValues[4], [null]);
  await assert.rejects(svc.upload(workbook([['2026-01-02', 'Banana Strudel', 3]]), ownerId), (e) => e.details.some((d) => d.column === 'total_harga'));
  assert.equal(state.committed, 1);
});
test('blank production does not relax five headers, duplicates or atomic import validation', async () => {
  const { db, state } = importDb(); const svc = new ImportsService(db, config);
  await assert.rejects(svc.upload({ originalname: 'historical.csv', buffer: Buffer.from(HEADERS.slice(0, 4).join(',') + '\n2026-01-01,Banana Strudel,3,100') }, ownerId), (e) => e.details.some((d) => d.code === 'MISSING_COLUMN' && d.column === 'jumlah_produksi'));
  await assert.rejects(svc.upload(file(['2026-01-01,Banana Strudel,3,100,', '2026-01-01,Banana Strudel,2,100,']), ownerId), (e) => e.details.some((d) => d.code === 'DUPLICATE_IN_FILE'));
  for (const bad of ['null', '-1', '3.5']) await assert.rejects(svc.upload(file(['2026-01-01,Banana Strudel,3,100,', `2026-01-02,Banana Strudel,3,100,${bad}`]), ownerId), (e) => e.details.some((d) => d.row === 3 && d.column === 'jumlah_produksi'));
  assert.equal(state.committed, 0); assert.equal(state.insertedValues, null);
});
test('inactive products, empty template, missing file and oversized file return useful errors', async () => {
  const { db, state } = importDb(); const svc = new ImportsService(db, { ...config, uploadMaxBytes: 500 }); state.active = false;
  await assert.rejects(svc.upload(file(['2026-01-01,Banana Strudel,3,100,5']), ownerId), (e) => e.details[0].code === 'INACTIVE_PRODUCT');
  await assert.rejects(svc.upload(file([]), ownerId), (e) => e.code === 'IMPORT_EMPTY_FILE' && Boolean(e.meta.import_id));
  await assert.rejects(svc.upload(null, ownerId), (e) => e.details[0].code === 'REQUIRED');
  await assert.rejects(svc.upload({ originalname: 'large.csv', buffer: Buffer.alloc(501) }, ownerId), (e) => e.code === 'FILE_TOO_LARGE');
});
test('real multipart middleware accepts file and reports upload-limit failure', async () => {
  const { db, state } = importDb(); const query = db.query;
  db.query = (sql, values) => sql.includes('SELECT id,full_name,email') ? Promise.resolve({ rows: [{ id: ownerId, token_version: 0, is_active: true }] }) : query(sql, values);
  const app = createApplication({ db, config: { ...config, uploadMaxBytes: 150 }, limits: false });
  const auth = `Bearer ${jwt.sign({ token_version: 0 }, config.jwtSecret, { subject: ownerId })}`;
  const data = multipart(file(['2026-01-01,Banana Strudel,3,100,5']).buffer);
  const result = await inject(app, { path: '/api/v1/sales/imports', method: 'POST', ...data, headers: { ...data.headers, Authorization: auth } });
  assert.equal(result.status, 201, JSON.stringify(result.json)); assert.equal(state.committed, 1);
  const large = multipart(Buffer.alloc(151)); const rejected = await inject(app, { path: '/api/v1/sales/imports', method: 'POST', ...large, headers: { ...large.headers, Authorization: auth } });
  assert.equal(rejected.status, 413); assert.equal(rejected.json.error.details[0].column, 'file');
});
test('PATCH merges old values and rolls back when production becomes lower than sold', async () => {
  const queries = []; const db = { query: async (sql) => { queries.push(sql); return { rows: sql.includes('FOR UPDATE') ? [{ product_id: product.id, sale_date: '2026-01-01', quantity_sold: 4, quantity_produced: 6, total_amount: '100.00' }] : [] }; }, connect: async () => ({ query: db.query, release() {} }) };
  await assert.rejects(new SalesService(db, config).update(runId, { quantity_produced: 3 }), (e) => e.details[0].code === 'SOLD_EXCEEDS_PRODUCED');
  assert.ok(queries.includes('ROLLBACK')); assert.equal(queries.some((q) => q.startsWith('UPDATE daily_sales')), false);
});
function predictionDb() {
  const state = { run: null, items: [], historyDays: 14, inserts: 0, unknownProductionDays: 0 };
  const db = { query: async (sql, values = []) => {
    if (sql.startsWith('SELECT id AS product_id')) return { rows: [{ product_id: product.id, name: product.name, unit_label: 'pcs' }] };
    if (sql.startsWith('SELECT max')) return { rows: [{ latest_sale_date: state.historyLatest || today() }] };
    if (sql.includes('FROM daily_sales WHERE')) return { rows: Array.from({ length: state.historyDays }, (_, i) => ({ product_id: product.id, sale_date: addDays(state.historyLatest || today(), -i), quantity_sold: 4, quantity_produced: i < state.unknownProductionDays ? null : 5, waste_quantity: i < state.unknownProductionDays ? null : 1, total_amount: '100.05' })) };
    if (sql.startsWith('INSERT INTO prediction_runs')) {
      state.inserts++; state.run = { id: runId, requested_by: values[0], request_key: values[1], target_date: values[2], history_start_date: values[3], history_end_date: values[4], input_snapshot: JSON.parse(values[5]), status: 'processing', error_code: null, explanation: null }; return { rows: [{ id: runId }] };
    }
    if (sql.includes('WHERE request_key=$1')) return { rows: state.run?.request_key === values[0] ? [state.run] : [] };
    if (sql.includes('SELECT status FROM prediction_runs')) return { rows: [state.run] };
    if (sql.includes('SELECT * FROM prediction_runs')) return { rows: [state.run] };
    if (sql.startsWith('INSERT INTO prediction_items')) state.items.push({ prediction_run_id: runId, product_id: values[1], product_name_snapshot: values[2], predicted_demand: values[3].toFixed(3), recommended_quantity: values[4], predicted_lower: values[5], predicted_upper: values[6], peluang_laku: values[7] === null ? null : values[7].toFixed(3), status_laku: values[8] });
    if (sql.includes("SET status='succeeded'")) Object.assign(state.run, { status: 'succeeded', model_version: values[1], recommendation_rule_version: values[2], explanation: values[3], explanation_source: values[4], explanation_error_code: values[5] });
    if (sql.includes("SET status='failed'") && sql.includes('error_code=$2')) Object.assign(state.run, { status: 'failed', error_code: values[1] });
    if (sql.includes('FROM prediction_items')) return { rows: state.items };
    return { rows: [] };
  }, connect: async () => ({ query: db.query, release() {} }) };
  return { db, state };
}
test('prediction persists exact snapshot/decimals, falls back on explanation failure, replays without AE', async () => {
  const { db, state } = predictionDb(); let calls = 0;
  const ai = { post: async (path, payload) => { calls++; if (path.includes('explanations')) throw new ApiError('EXPLANATION_QUOTA_EXCEEDED', 503); return { contract_version: '1', target_date: payload.target_date, model_version: 'test-v1', recommendation_rule_version: 'rule-v1', items: [{ product_id: product.id, predicted_demand: 4.125, recommended_quantity: 5 }] }; } };
  const svc = new PredictionsService(db, config, ai); const key = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
  const result = await svc.create(ownerId, key, 'req_test'); assert.equal(result.status, 201); assert.equal(result.data.items[0].predicted_demand, '4.125');
  assert.equal(result.data.explanation.source, 'fallback'); assert.equal(result.data.explanation.error_code, 'EXPLANATION_QUOTA_EXCEEDED');
  assert.equal(state.run.input_snapshot.history[0].total_amount, '100.05'); assert.equal(state.run.input_snapshot.history_window.missing_dates, 'omitted');
  assert.equal((await svc.replay(key, ownerId)).status, 200); await svc.get(runId); assert.equal(calls, 2); assert.equal(state.inserts, 1);
});
test('forecast failure saves failed run with no items and ID in error metadata', async () => {
  const { db, state } = predictionDb(); const svc = new PredictionsService(db, config, { post: async () => { throw new ApiError('AI_TIMEOUT', 504); } });
  await assert.rejects(svc.create(ownerId), (e) => e.code === 'AI_TIMEOUT' && e.meta.prediction_run_id === runId);
  assert.equal(state.run.status, 'failed'); assert.equal(state.run.error_code, 'AI_TIMEOUT'); assert.deepEqual(state.items, []);
});
test('historical forecasts persist quality metadata and disclose old dates even when explanation succeeds', async () => {
  const { db, state } = predictionDb(); state.historyLatest = addDays(today(), -10);
  const ai = { async post(path, payload) {
    if (path.endsWith('/explanations')) return { explanation: 'Rekomendasi Banana Strudel 4 pcs.' };
    return { contract_version: '1', target_date: payload.target_date, model_version: 'lightgbm-v1', recommendation_rule_version: 'rule-round-v1', items: [{ product_id: product.id, predicted_demand: 4, recommended_quantity: 4 }] };
  } };
  const result = await new PredictionsService(db, config, ai).create(ownerId);
  assert.equal(result.status, 201); assert.equal(result.data.explanation.source, 'ai');
  assert.equal(result.data.data_quality.operational_ready, false);
  assert.equal(result.data.data_quality.observed_entries, 14);
  assert(result.data.explanation.text.includes(formatTanggal(state.historyLatest)));
  assert.equal(state.run.input_snapshot.data_quality.data_fresh, false);
});
test('forecast and snapshots retain unknown production; explanation never treats it as zero waste', async () => {
  for (const missing of [0, 1, 14]) {
    const { db, state } = predictionDb(); state.unknownProductionDays = missing;
    let forecastPayload, explanationPayload;
    const ai = { post: async (path, payload) => {
      if (path.includes('explanations')) { explanationPayload = payload; throw new ApiError('EXPLANATION_UNAVAILABLE', 503); }
      forecastPayload = payload;
      return { contract_version: '1', target_date: payload.target_date, model_version: 'test', recommendation_rule_version: 'test', items: [{ product_id: product.id, predicted_demand: 4, recommended_quantity: 5 }] };
    } };
    const result = await new PredictionsService(db, config, ai).create(ownerId);
    assert.equal(result.status, 201);
    assert.equal(forecastPayload.history.filter((r) => r.quantity_produced === null).length, missing);
    assert.deepEqual(state.run.input_snapshot.history, forecastPayload.history);
    const recent = explanationPayload.context.recent_7_days[0];
    assert.equal(recent.avg_sold, 4); assert.equal(recent.recorded_days, 7);
    assert.equal(recent.production_recorded_days, 7 - Math.min(7, missing));
    assert.equal(recent.avg_waste, missing ? null : 1);
    assert.equal(result.data.explanation.text.includes('Data produksi belum lengkap'), missing > 0);
  }
});
test('insufficient history stops before creating a run or invoking AE', async () => {
  const { db, state } = predictionDb(); state.historyDays = 13;
  await assert.rejects(new PredictionsService(db, config, { post: async () => assert.fail('AE must not be called') }).create(ownerId), (e) => e.code === 'INSUFFICIENT_HISTORY' && e.details[0].recorded_days === 13);
  assert.equal(state.run, null);
});
test('processing key returns conflict with the existing run ID', async () => {
  const { db, state } = predictionDb(); state.run = { id: runId, request_key: runId, requested_by: ownerId, status: 'processing' };
  await assert.rejects(new PredictionsService(db, config, {}).replay(runId, ownerId), (e) => e.status === 409 && e.meta.prediction_run_id === runId);
});
test('dashboard missing dates stay null while recorded zero stays zero', async () => {
  const db = { query: async (sql) => ({ rows: sql.startsWith('SELECT id,name') ? [product] : [{ product_id: product.id, sale_date: '2026-01-02', quantity_sold: 0, quantity_produced: 0 }] }) };
  const result = await new DashboardService(db, config).trend({ date_from: '2026-01-01', date_to: '2026-01-02' });
  assert.equal(result.series[0].points[0].quantity_sold, null); assert.equal(result.series[0].points[1].quantity_sold, 0);
});
test('DS findings overlap the period or fall back to the latest with a note; missing file is empty, not fabricated insights', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'bananettes-insights-'));
  try {
    const insightsFile = join(directory, 'insights.json'); const svc = new DashboardService({}, { ...config, insightsFile });
    const filter = { date_from: '2026-01-01', date_to: '2026-01-31', product_id: product.id };
    assert.deepEqual((await svc.insights(filter)).items, []);
    const item = { id: 'finding-1', title: 'Temuan', description: 'Temuan DS.', category: 'tren', period_start: '2026-01-01', period_end: '2026-01-05', product_ids: [product.id] };
    await writeFile(insightsFile, JSON.stringify({ dataset_version: 'test', generated_at: '2026-01-06T00:00:00+08:00', items: [item] }));
    assert.equal((await svc.insights(filter)).items.length, 1); assert.equal((await svc.insights({ ...filter, product_id: ownerId })).items.length, 0);
    const overlap = await svc.insights({ ...filter, date_from: '2026-01-03' });
    assert.equal(overlap.items.length, 1); assert.equal(overlap.note, null);
    const later = await svc.insights({ ...filter, date_from: '2026-02-01', date_to: '2026-02-28' });
    assert.equal(later.items.length, 1); assert.match(later.note, /2026-01-01 s\.d\. 2026-01-05/);
    const other = await svc.insights({ ...filter, product_id: ownerId, date_from: '2026-02-01', date_to: '2026-02-28' });
    assert.deepEqual(other.items, []); assert.match(other.note, /belum tersedia/);
  } finally { await rm(directory, { recursive: true }); }
});
test('status laku from AE is stored and returned; missing values stay null', async () => {
  const { db, state } = predictionDb();
  const ai = { async post(path, payload) {
    if (path.endsWith('/explanations')) return { explanation: 'Rekomendasi Banana Strudel 4 pcs.' };
    return { contract_version: '1', target_date: payload.target_date, model_version: 'lightgbm-v1', recommendation_rule_version: 'rule-round-v1', items: [{ product_id: product.id, predicted_demand: 4, recommended_quantity: 4, peluang_laku: 0.22, status_laku: 'preorder' }] };
  } };
  const result = await new PredictionsService(db, config, ai).create(ownerId);
  assert.equal(result.data.items[0].peluang_laku, '0.220'); assert.equal(result.data.items[0].status_laku, 'preorder');
  state.items[0] = { ...state.items[0], peluang_laku: undefined, status_laku: undefined };
  const old = await new PredictionsService(db, config, ai).get(runId);
  assert.equal(old.items[0].peluang_laku, null); assert.equal(old.items[0].status_laku, null);
});
