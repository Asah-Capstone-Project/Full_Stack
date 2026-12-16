import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import createApplication, { ROUTES } from '../src/api/app.js';
import { ApiError, addDays, today, decimal, ratio, timestamp, formatTanggal } from '../src/api/core.js';
import { validateSale, validate, patchSchema, loginSchema, emptySchema, filters, dashboardQuery, validateForecast } from '../src/api/validation.js';
import { parseCsv, HEADERS, makeTemplate } from '../src/api/imports.js';
import { workbookRows, makeWorkbook, readZip, writeZip } from '../src/api/xlsx.js';
import { DS_HEADERS } from '../src/api/ds-sales.js';
import { AiClient } from '../src/api/ai.js';
import { config, product, ownerId, inject } from './helpers.js';
const sale = { product_id: product.id, sale_date: '2026-01-01', quantity_sold: 3, quantity_produced: 5, total_amount: '1234.50' };
const errorCode = (code) => (e) => e instanceof ApiError && e.code === code;

test('WITA changes date at 16:00 UTC; timestamps retain +08:00', () => {
  assert.equal(today(config.timezone, new Date('2026-11-22T16:01:00Z')), '2026-11-23');
  assert.equal(timestamp('2026-11-22T16:01:00Z'), '2026-11-23T00:01:00+08:00');
});
test('money is canonical text without rounding or thousands separators', () => {
  assert.equal(decimal('999999999999.99'), '999999999999.99'); assert.equal(decimal(0), '0.00');
  for (const n of ['1,000', '-1', '1.001', '1e3', true, null, '1000000000000']) assert.equal(decimal(n), null);
  assert.equal(ratio('0', '0'), null); assert.equal(ratio(1, 3), '33.33');
});
for (const [name, patch, code] of [
  ['invalid calendar date', { sale_date: '2026-02-30' }, 'INVALID_DATE'],
  ['future date', { sale_date: addDays(today(), 1) }, 'FUTURE_DATE_NOT_ALLOWED'],
  ['sold exceeds produced', { quantity_sold: 6 }, 'SOLD_EXCEEDS_PRODUCED'],
  ['fractional quantity', { quantity_sold: 1.1 }, 'NOT_INTEGER'],
  ['negative quantity', { quantity_sold: -1 }, 'NEGATIVE_VALUE'],
  ['text quantity', { quantity_sold: '3' }, 'NOT_INTEGER'],
  ['oversized quantity', { quantity_produced: 2147483648 }, 'OUT_OF_RANGE'],
  ['read-only field', { waste_quantity: 2 }, 'READ_ONLY_FIELD'],
  ['unknown field', { total_price: 3 }, 'UNKNOWN_FIELD'],
]) test(`sales rejects ${name}`, () => assert.throws(() => validateSale({ ...sale, ...patch }, config.timezone), (e) => e.details.some((d) => d.code === code)));
test('sales accepts unknown production without inventing zero; known zero remains constrained', () => {
  const historical = { ...sale }; delete historical.quantity_produced;
  assert.equal(validateSale(historical, config.timezone).quantity_produced, null);
  assert.equal(validateSale({ ...sale, quantity_produced: null }, config.timezone).quantity_produced, null);
  assert.equal(validateSale({ ...sale, quantity_sold: 0, quantity_produced: 0 }, config.timezone).quantity_produced, 0);
  assert.throws(() => validateSale({ ...sale, quantity_produced: 0 }, config.timezone), (e) => e.details.some((d) => d.code === 'SOLD_EXCEEDS_PRODUCED'));
  for (const value of ['', 'null', '5', false, -1, 1.5]) assert.throws(() => validateSale({ ...sale, quantity_produced: value }, config.timezone), errorCode('VALIDATION_FAILED'));
  assert.deepEqual(validate(patchSchema, { total_amount: '200.00' }), { total_amount: '200.00' });
  assert.deepEqual(validate(patchSchema, { quantity_produced: null }), { quantity_produced: null });
});
test('mandatory bodies and PATCH-empty reject; predictions permit no body', () => {
  for (const s of [loginSchema, patchSchema]) assert.throws(() => validate(s, undefined), errorCode('VALIDATION_FAILED'));
  assert.throws(() => validateSale(undefined, config.timezone), errorCode('VALIDATION_FAILED'));
  assert.throws(() => validate(patchSchema, {}), errorCode('VALIDATION_FAILED'));
  assert.deepEqual(validate(emptySchema, undefined), {});
  assert.throws(() => validate(emptySchema, { target_date: '2026-12-01' }), errorCode('VALIDATION_FAILED'));
});
test('dashboard range defaults to 30 days and refuses >366 days', () => {
  const f = filters(dashboardQuery, {}, config.timezone, true); assert.equal(f.date_from, addDays(f.date_to, -29));
  assert.throws(() => filters(dashboardQuery, { date_from: '2025-01-01', date_to: '2026-01-02' }, config.timezone, true), errorCode('VALIDATION_FAILED'));
});
test('CSV comma/semicolon, BOM, quoted commas and physical multiline row numbers', () => {
  const a = parseCsv(Buffer.from('\ufeffa;b\r\n"hello;world";"line\nnext"\r\nx;y'));
  assert.deepEqual(a.map((r) => r.row), [1, 2, 4]); assert.equal(a[1].cells[0], 'hello;world');
  assert.equal(parseCsv(Buffer.from('a,b\n"say ""yes""",3'))[1].cells[0], 'say "yes"');
  assert.throws(() => parseCsv(Buffer.from('a,b\n"bad,3')), errorCode('IMPORT_VALIDATION_FAILED'));
  assert.throws(() => parseCsv(Buffer.from([255, 254, 0])), errorCode('UNSUPPORTED_FILE_TYPE'));
});
test('CSV and XLSX templates use the five DS headers and no sample sales', async () => {
  assert.equal((await makeTemplate('csv', [product])).toString(), `${DS_HEADERS.join(',')}\n`);
  const file = await makeTemplate('xlsx', [product]); assert.deepEqual(workbookRows(file, 10000), [{ row: 1, cells: DS_HEADERS }]);
  assert.match(readZip(file).get('xl/workbook.xml').toString(), /Petunjuk/);
  const sheet = readZip(file).get('xl/worksheets/sheet1.xml').toString();
  assert.match(sheet, /state="frozen"/);
  assert.match(sheet, /sqref="C2:C10001"><formula1>"Reguler,Promo\/Hampers"/);
  assert.match(readZip(file).get('xl/styles.xml').toString(), /yyyy\\-mm\\-dd/);
});
test('XLSX roundtrip preserves decimals and rejects forged ZIP lengths and CRC', () => {
  const file = makeWorkbook([{ name: 'Penjualan', rows: [HEADERS, ['2026-01-01', 'Banana Strudel', '4', '1000.05', '6']] }]);
  assert.equal(workbookRows(file, 100)[1].cells[3], '1000.05');
  const corrupt = Buffer.from(file); corrupt[50] ^= 1; assert.throws(() => workbookRows(corrupt, 100), errorCode('UNSUPPORTED_FILE_TYPE'));
  const bomb = Buffer.from(file); const central = bomb.indexOf(Buffer.from('504b0102', 'hex')); bomb.writeUInt32LE(100000000, central + 24);
  assert.throws(() => workbookRows(bomb, 100), errorCode('FILE_TOO_LARGE'));
  assert.throws(() => workbookRows(Buffer.from('x'), 100), errorCode('UNSUPPORTED_FILE_TYPE'));
});
test('XLSX rejects DOCTYPE and formulas, supports shared strings and numeric Excel dates', () => {
  const entries = readZip(makeWorkbook([{ name: 'Penjualan', rows: [HEADERS] }]));
  const ns = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  entries.set('xl/sharedStrings.xml', Buffer.from(`<sst xmlns="${ns}"><si><t>Banana Strudel</t></si></sst>`));
  entries.set('xl/styles.xml', Buffer.from(`<styleSheet xmlns="${ns}"><cellXfs><xf numFmtId="0"/><xf numFmtId="14"/></cellXfs></styleSheet>`));
  entries.set('xl/worksheets/sheet1.xml', Buffer.from(`<worksheet xmlns="${ns}"><sheetData><row r="2"><c r="A2" s="1"><v>46023</v></c><c r="B2" t="s"><v>0</v></c><c r="C2"><f>1+2</f><v>3</v></c></row></sheetData></worksheet>`));
  const row = workbookRows(writeZip([...entries]), 100)[0]; assert.equal(row.row, 2); assert.deepEqual(row.cells, ['2026-01-01', 'Banana Strudel', '#INVALID_CELL']);
  entries.set('xl/workbook.xml', Buffer.from('<!DOCTYPE x [<!ENTITY x "bad">]><x/>'));
  assert.throws(() => workbookRows(writeZip([...entries]), 100), errorCode('UNSUPPORTED_FILE_TYPE'));
});
const payload = { target_date: '2026-11-24', products: [{ product_id: product.id }] };
const forecast = { contract_version: '1', target_date: payload.target_date, model_version: 'test', recommendation_rule_version: 'test', items: [{ product_id: product.id, predicted_demand: 4.125, recommended_quantity: 5, predicted_lower: 3, predicted_upper: 6 }] };
test('forecast keeps decimal demand and requires exactly the requested products', () => {
  assert.equal(validateForecast(forecast, payload).items[0].predicted_demand, 4.125);
  for (const patch of [{ items: [] }, { target_date: '2020-01-01' }, { items: [...forecast.items, ...forecast.items] }, { items: [{ ...forecast.items[0], product_id: ownerId }] }, { items: [{ ...forecast.items[0], predicted_demand: -1 }] }, { items: [{ ...forecast.items[0], predicted_lower: 5 }] }, { items: [{ ...forecast.items[0], predicted_demand: 4.1234 }] }]) assert.throws(() => validateForecast({ ...forecast, ...patch }, payload), errorCode('AI_BAD_RESPONSE'));
});
test('forecast keeps valid status laku and clears invalid pairs without failing', () => {
  const withLaku = (extra) => validateForecast({ ...forecast, items: [{ ...forecast.items[0], ...extra }] }, payload).items[0];
  assert.deepEqual([withLaku({ peluang_laku: 0.884, status_laku: 'laku' }).peluang_laku, withLaku({ peluang_laku: 0.884, status_laku: 'laku' }).status_laku], [0.884, 'laku']);
  for (const extra of [{}, { peluang_laku: null, status_laku: null }, { peluang_laku: 1.5, status_laku: 'laku' }, { peluang_laku: 0.3, status_laku: 'habis' }, { peluang_laku: 0.3 }, { status_laku: 'preorder' }]) {
    const item = withLaku(extra);
    assert.equal(item.peluang_laku, null); assert.equal(item.status_laku, null);
  }
});
for (const status of [500, 503, 429]) test(`AE ${status} retries forecast once`, async () => {
  let calls = 0; const ai = new AiClient(config.ai, async () => { calls++; return new Response('{}', { status }); });
  await assert.rejects(ai.post('/v1/forecast', {}), errorCode('AI_UNAVAILABLE')); assert.equal(calls, 2);
});
for (const [status, code] of [[400, 'AI_BAD_RESPONSE'], [422, 'AI_BAD_RESPONSE'], [401, 'AI_UNAVAILABLE'], [403, 'AI_UNAVAILABLE']]) test(`AE ${status} is mapped without retry`, async () => {
  let calls = 0; const ai = new AiClient(config.ai, async () => { calls++; return new Response('{}', { status }); });
  await assert.rejects(ai.post('/v1/forecast', {}), errorCode(code)); assert.equal(calls, 1);
});
test('AE status is logged without key or body', async () => {
  const logs = [];
  const ai = new AiClient(config.ai, async () => new Response('{"secret":"body"}', { status: 401 }), (...args) => logs.push(args.join(' ')));
  await assert.rejects(ai.post('/v1/forecast', {}, { requestId: 'req-1' }), errorCode('AI_UNAVAILABLE'));
  assert.deepEqual(logs, ['AE /v1/forecast HTTP 401 req-1']);
  assert.ok(!logs.join().includes('body') && !logs.join().includes(config.ai.apiKey || '\0'));
});
test('AE timeout maps to 504 after one retry; bad JSON to 502', async () => {
  let calls = 0; const ai = new AiClient(config.ai, async () => { calls++; throw new DOMException('timeout', 'TimeoutError'); });
  await assert.rejects(ai.post('/v1/forecast', {}), (e) => e.code === 'AI_TIMEOUT' && e.status === 504); assert.equal(calls, 2);
  await assert.rejects(new AiClient(config.ai, async () => new Response('bad')).post('/v1/forecast', {}), errorCode('AI_BAD_RESPONSE'));
});
test('explanation quota is not retried; exhausted shared budget stops requests', async () => {
  let calls = 0; const ai = new AiClient(config.ai, async () => { calls++; return new Response('{}', { status: 429 }); });
  await assert.rejects(ai.post('/v1/explanations', {}, { explanation: true }), errorCode('EXPLANATION_QUOTA_EXCEEDED')); assert.equal(calls, 1);
  await assert.rejects(ai.post('/v1/forecast', {}, { deadline: Date.now() - 1 }), errorCode('AI_TIMEOUT')); assert.equal(calls, 1);
});
test('route inventory exactly matches all 25 endpoints in v1.3', async () => {
  const catalogue = JSON.parse(await readFile(new URL('../data/error-codes.json', import.meta.url)));
  assert.equal(ROUTES.length, 25);
  assert.deepEqual(ROUTES.map(([m, p]) => `${m} /api/v1${p.replace(':id', '{id}')}`).sort(), Object.keys(catalogue.endpoint_errors).sort());
});
const noDb = { query: async () => { throw new Error('DB unavailable'); } };
test('liveness works without DB; readiness returns 503 with stable request ID', async () => {
  const app = createApplication({ db: noDb, config, limits: false });
  const live = await inject(app); assert.equal(live.status, 200); assert.equal(live.json.meta.request_id, live.headers['x-request-id']);
  const ready = await inject(app, { path: '/api/v1/health/ready' }); assert.equal(ready.status, 503); assert.equal(ready.json.error.code, 'DB_UNAVAILABLE');
});
test('deferred endpoints return 404; protected routes require JWT; malformed JSON is 400', async () => {
  const app = createApplication({ db: noDb, config, limits: false });
  for (const path of ['/api/v1/auth/logout', '/api/v1/products']) assert.equal((await inject(app, { path, method: 'POST', body: {} })).status, 404);
  assert.equal((await inject(app, { path: '/api/v1/sales' })).status, 401);
  const malformed = await inject(app, { path: '/api/v1/auth/login', method: 'POST', raw: Buffer.from('{broken') }); assert.equal(malformed.status, 400);
  assert.equal((await inject(app, { path: '/api/v1/auth/login', method: 'POST' })).status, 400);
});
test('login email is case-insensitive, JWT 1h, inactive/revoked accounts rejected', async () => {
  const user = { id: ownerId, email: 'owner@example.test', full_name: 'Owner', token_version: 0, is_active: true, password_hash: await bcrypt.hash('test-password', 10) };
  const app = createApplication({ db: { query: async () => ({ rows: [user] }) }, config, limits: false });
  const login = await inject(app, { method: 'POST', path: '/api/v1/auth/login', body: { email: 'OWNER@example.test', password: 'test-password' } });
  assert.equal(login.status, 200); assert.equal(login.json.data.expires_in, 3600); assert.equal(login.json.data.user.password_hash, undefined);
  const headers = { Authorization: `Bearer ${login.json.data.access_token}` };
  assert.equal((await inject(app, { path: '/api/v1/auth/me', headers })).status, 200);
  user.token_version++; assert.equal((await inject(app, { path: '/api/v1/auth/me', headers })).status, 401);
  user.token_version = 0; user.is_active = false; assert.equal((await inject(app, { path: '/api/v1/auth/me', headers })).status, 403);
  const invalid = jwt.sign({ token_version: 0 }, config.jwtSecret, { subject: '------------------------------------' });
  assert.equal((await inject(app, { path: '/api/v1/auth/me', headers: { Authorization: `Bearer ${invalid}` } })).status, 401);
});
test('sixth login attempt returns 429 and Retry-After', async () => {
  const app = createApplication({ db: { query: async () => ({ rows: [] }) }, config });
  let result; for (let i = 0; i < 6; i++) result = await inject(app, { method: 'POST', path: '/api/v1/auth/login', body: { email: 'none@example.test', password: 'wrong-password' } });
  assert.equal(result.status, 429); assert.ok(Number(result.headers['retry-after']) > 0); assert.equal(result.json.error.code, 'RATE_LIMITED');
});

test('independent openpyxl fixture: numeric dates, decimals, zeros and formula rejection', async () => {
  const rows = workbookRows(await readFile(new URL('./fixtures/sales-openpyxl.xlsx', import.meta.url)), 100);
  assert.deepEqual(rows[1].cells, ['2026-01-01', 'Banana Strudel', '3', '1000.05', '5']);
  assert.deepEqual(rows[2].cells.slice(2), ['0', '0', '0']);
  assert.equal(rows[3].cells[2], '#INVALID_CELL');
});
test('formatTanggal shows Indonesian short dates', () => {
  assert.equal(formatTanggal('2026-10-31'), '31 Okt 2026');
  assert.equal(formatTanggal('2026-01-05'), '5 Jan 2026');
  assert.equal(formatTanggal('2026-05-09'), '9 Mei 2026');
});
