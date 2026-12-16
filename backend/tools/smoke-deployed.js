import { readFileSync } from 'node:fs';
import dotenv from 'dotenv';

// Read credentials without exporting them or printing responses that contain tokens/data.
// Never insert demo sales into the operational database. Avoid prediction list/detail:
// they recover stale runs. The separate readiness endpoint is read-only.
let local = {};
try { local = dotenv.parse(readFileSync(new URL('../.env', import.meta.url))); }
catch (error) { if (error.code !== 'ENOENT') throw error; }
const setting = (key) => process.env[key] ?? local[key];
const base = new URL(process.env.SMOKE_BASE_URL || 'https://backend-lac-iota-44.vercel.app/api/v1');
if (base.protocol !== 'https:' || base.username || base.password || base.search || base.hash || base.pathname !== '/api/v1') {
  throw new Error('SMOKE_BASE_URL harus HTTPS dengan path /api/v1 tanpa kredensial, query, atau trailing slash.');
}
const email = setting('SMOKE_EMAIL') || setting('SEED_OWNER_EMAIL');
const password = setting('SMOKE_PASSWORD') || setting('SEED_OWNER_PASSWORD');
const origin = process.env.SMOKE_ORIGIN || 'http://localhost:5173';
let token;
let passed = 0;
let failed = 0;
const expect = (condition, message) => { if (!condition) throw new Error(message); };
async function request(path, { auth = false, method = 'GET', body, headers = {} } = {}) {
  const response = await fetch(`${base.href}${path}`, {
    method, redirect: 'error', signal: AbortSignal.timeout(30000),
    headers: { ...(auth ? { Authorization: `Bearer ${token}` } : {}), ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...headers },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const text = await response.text();
  let json;
  try { json = JSON.parse(text); } catch { /* Templates and OPTIONS have no JSON envelope. */ }
  return { response, json, text };
}
function envelope(result, status, code) {
  const vercelError = result.response.headers.get('x-vercel-error');
  const platform = vercelError && /^[A-Z0-9_]+$/.test(vercelError) ? ` (Vercel ${vercelError})` : '';
  expect(result.response.status === status, `HTTP ${result.response.status}${platform}; expected ${status}`);
  expect(result.json?.success === (status < 400), 'Invalid success envelope');
  expect(Boolean(result.json?.meta?.request_id), 'Missing request ID');
  expect(result.response.headers.get('x-request-id') === result.json.meta.request_id, 'Request ID header mismatch');
  if (code) expect(result.json?.error?.code === code, `Expected error code ${code}`);
}
async function check(label, run) {
  try { await run(); passed++; console.log(`PASS ${label}`); return true; }
  catch (error) {
    failed++;
    // No request/response dump: it may contain credentials or business data.
    console.error(`FAIL ${label}: ${error.name === 'TypeError' ? 'Network/redirect failure' : error.message}`);
    return false;
  }
}

console.log(`Target: ${base.origin}${base.pathname}`);
const healthy = await check('health v1.5', async () => {
  const r = await request('/health'); envelope(r, 200);
  expect(r.json.data?.service === 'bananettes-api' && r.json.data?.version === '1.5.0' && r.json.data?.status === 'ok', 'Unexpected application service/version/status');
});
if (!healthy) {
  console.log('API health check failed. Check the Vercel build, framework preset, and routing before testing the database or login.');
  console.log(`Result: ${passed} passed, ${failed} failed. Remaining checks skipped; no login credentials sent.`);
  process.exit(1);
}
await check('database readiness', async () => {
  const r = await request('/health/ready'); envelope(r, 200);
  expect(r.json.data?.database === 'ok', 'Database not ready');
});
await check('protected endpoint rejects missing token', async () => envelope(await request('/products'), 401, 'UNAUTHORIZED'));
await check('protected endpoint rejects invalid token', async () => envelope(await request('/products', { headers: { Authorization: 'Bearer invalid' } }), 401, 'UNAUTHORIZED'));
await check('unknown route returns application 404', async () => envelope(await request('/smoke-route-does-not-exist'), 404, 'ROUTE_NOT_FOUND'));
await check(`CORS preflight allows ${origin}`, async () => {
  const r = await request('/products', { method: 'OPTIONS', headers: { Origin: origin, 'Access-Control-Request-Method': 'GET', 'Access-Control-Request-Headers': 'authorization' } });
  expect(r.response.status === 204, `HTTP ${r.response.status}; expected 204`);
  expect(r.response.headers.get('access-control-allow-origin') === origin, 'Origin is not allowed by deployed CORS configuration');
  expect(r.response.headers.get('access-control-allow-headers')?.toLowerCase().includes('authorization'), 'Authorization header not allowed');
});
await check('CORS does not allow an unrelated origin', async () => {
  const r = await request('/products', { method: 'OPTIONS', headers: { Origin: 'https://smoke-untrusted.invalid', 'Access-Control-Request-Method': 'GET' } });
  expect(r.response.status === 204, `HTTP ${r.response.status}; expected 204`);
  expect(Boolean(r.response.headers.get('x-request-id')), 'Missing application request ID');
  expect(!r.response.headers.has('access-control-allow-origin'), 'Unexpected origin allowed');
});
const authenticated = await check('login and one-hour token', async () => {
  expect(Boolean(email && password), 'Set SMOKE_EMAIL/SMOKE_PASSWORD or local SEED_OWNER_EMAIL/SEED_OWNER_PASSWORD');
  const r = await request('/auth/login', { method: 'POST', body: { email, password } }); envelope(r, 200);
  expect(typeof r.json.data?.access_token === 'string' && r.json.data.access_token.length > 0, 'Missing access token');
  expect(r.json.data.token_type === 'Bearer' && r.json.data.expires_in === 3600, 'Unexpected token type/lifetime');
  token = r.json.data.access_token;
});
if (authenticated) {
  await check('authenticated profile', async () => {
    const r = await request('/auth/me', { auth: true }); envelope(r, 200);
    expect(r.json.data?.email?.toLowerCase() === email.trim().toLowerCase(), 'Unexpected authenticated user');
  });
  await check('product list', async () => {
    const r = await request('/products', { auth: true }); envelope(r, 200);
    expect(Array.isArray(r.json.data) && r.json.data.length > 0, 'No active products available');
    const detail = await request(`/products/${r.json.data[0].id}`, { auth: true }); envelope(detail, 200);
  });
  await check('sales list', async () => {
    const r = await request('/sales?limit=1', { auth: true }); envelope(r, 200);
    expect(Array.isArray(r.json.data), 'Invalid sales list');
  });
  await check('prediction data readiness (read-only)', async () => {
    const r = await request('/predictions/readiness', { auth: true }); envelope(r, 200);
    const d = r.json.data;
    expect(typeof d?.data_ready === 'boolean' && Array.isArray(d?.products), 'Invalid prediction readiness');
    expect(Number.isInteger(d.required_days) && d.required_days > 0, 'Invalid required history days');
    expect(d.products.every((p) => Number.isInteger(p.recorded_days) && p.recorded_days >= 0
      && p.required_days === d.required_days && p.missing_days === Math.max(0, p.required_days - p.recorded_days)
      && p.data_ready === (p.recorded_days >= p.required_days && p.missing_product_dates === 0)), 'Inconsistent per-product readiness');
    const blockingCode = !d.products.length ? 'NO_ACTIVE_PRODUCTS'
      : d.products.some((p) => p.recorded_days < p.required_days) ? 'INSUFFICIENT_HISTORY'
      : d.products.some((p) => p.missing_product_dates > 0) ? 'INCOMPLETE_HISTORY' : null;
    expect(d.blocking_code === blockingCode && d.data_ready === (blockingCode === null), 'Inconsistent overall readiness');
  });
  for (const path of ['summary', 'sales-trend', 'waste', 'top-products', 'prediction-evaluation', 'insights']) {
    await check(`dashboard ${path}`, async () => {
      const r = await request(`/dashboard/${path}`, { auth: true }); envelope(r, 200);
      if (path === 'summary') {
        const d = r.json.data;
        expect(Number.isInteger(d?.production_missing_entries) && Number.isInteger(d?.production_recorded_entries), 'Missing v1.3 production coverage');
        expect(d.recorded_entries === d.production_missing_entries + d.production_recorded_entries, 'Inconsistent production coverage');
        if (d.recorded_entries === 0 || d.production_missing_entries > 0) {
          expect(d.total_produced === null && d.total_waste === null && d.waste_rate_percent === null, 'Unknown production incorrectly reported as complete');
        }
      }
    });
  }
  for (const format of ['csv', 'xlsx']) {
    await check(`download ${format} template`, async () => {
      const r = await request(`/sales/template?format=${format}`, { auth: true });
      expect(r.response.status === 200, `HTTP ${r.response.status}; expected 200`);
      expect(r.response.headers.get('content-disposition')?.includes(`.${format}`), 'Missing template filename');
      expect(r.text.length > 0, 'Empty template');
      if (format === 'csv') expect(r.text.replace(/^\uFEFF/, '').split(/\r?\n/)[0] === 'tanggal_transaksi,nama_produk,kategori_order,jumlah_terjual,total_harga', 'Unexpected CSV headers');
      else expect(r.text.startsWith('PK'), 'Invalid XLSX archive signature');
    });
  }
  await check('invalid sales filter rejected', async () => envelope(await request('/sales?limit=0', { auth: true }), 400, 'VALIDATION_FAILED'));
  await check('invalid dashboard date rejected', async () => envelope(await request('/dashboard/summary?date_from=invalid', { auth: true }), 400, 'VALIDATION_FAILED'));
} else {
  console.log('Authenticated checks not run because login failed.');
}
token = undefined;
console.log(`Result: ${passed} passed, ${failed} failed. No sales/import/prediction mutations requested.`);
process.exitCode = failed ? 1 : 0;
