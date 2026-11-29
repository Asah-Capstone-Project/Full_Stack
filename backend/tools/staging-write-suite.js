import { randomBytes } from 'node:crypto';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { HEADERS } from '../src/v12/imports.js';
import { makeWorkbook } from '../src/v12/xlsx.js';

export const STAGING_BASE = 'https://bananettes-spk-api-staging.vercel.app/api/v1';
export const RUN_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
export class StagingCheckError extends Error {}
// Only known codes and fixed descriptions are printed: external messages can contain secrets.
export function safeError(error) {
  if (error instanceof StagingCheckError) return error.message;
  const codes = new Set(['ENOTFOUND', 'ECONNREFUSED', 'ECONNRESET', 'EPIPE', 'ETIMEDOUT', 'ENOENT', 'EPERM',
    'UND_ERR_CONNECT_TIMEOUT', 'UND_ERR_SOCKET', 'UND_ERR_HEADERS_TIMEOUT', 'UND_ERR_BODY_TIMEOUT',
    'CERT_HAS_EXPIRED', 'UNABLE_TO_VERIFY_LEAF_SIGNATURE', 'DEPTH_ZERO_SELF_SIGNED_CERT',
    '23503', '23505', '28P01', '40001', '40P01', '55P03', '57014', '57P01', '57P02', '57P03', '08006']);
  const names = new Set(['Error', 'TypeError', 'SyntaxError', 'AbortError', 'TimeoutError', 'AggregateError']);
  const parts = [];
  for (let current = error, depth = 0; current && depth < 4; current = current.cause, depth++) {
    if (codes.has(current.code)) parts.push(current.code);
    else if (names.has(current.name)) parts.push(current.name);
    if (['Connection terminated unexpectedly', 'Connection terminated', 'Client has encountered a connection error and is not queryable'].includes(current.message)) parts.push('koneksi database terputus');
    if (current.message === 'Query read timeout') parts.push('batas waktu query database');
  }
  return `Operasi gagal (${parts.join(' / ') || 'error tidak dikenal'}). Detail rahasia tidak dicetak.`;
}
export async function withFreshConnection(createClient, action) {
  const client = createClient();
  try { await client.connect(); return await action(client); }
  finally { await client.end().catch(() => {}); }
}
const requireCheck = (value, message) => { if (!value) throw new StagingCheckError(message); };
export function identity(raw) {
  let url;
  try { url = new URL(raw); } catch { throw new StagingCheckError('Format koneksi database tidak valid.'); }
  requireCheck(['postgres:', 'postgresql:'].includes(url.protocol), 'Koneksi harus PostgreSQL.');
  return `${url.hostname.replace('-pooler.', '.')}:${url.port || '5432'}${url.pathname}`;
}
export function validateStaging(staging, local, requestedBase) {
  requireCheck(!requestedBase || requestedBase === STAGING_BASE, 'Target selain staging ditolak.');
  requireCheck(Boolean(staging.DATABASE_URL && staging.DATABASE_URL_POOLED), 'Isi kedua koneksi database di .env.staging.');
  requireCheck(identity(staging.DATABASE_URL) === identity(staging.DATABASE_URL_POOLED), 'Koneksi langsung dan pooled staging berbeda.');
  const direct = new URL(staging.DATABASE_URL), pooled = new URL(staging.DATABASE_URL_POOLED);
  requireCheck(direct.hostname.endsWith('.neon.tech') && !direct.hostname.includes('-pooler.') && pooled.hostname.includes('-pooler.'), 'Gunakan koneksi langsung dan pooled Neon staging.');
  requireCheck([direct, pooled].every(u => ['require', 'verify-full'].includes(u.searchParams.get('sslmode'))), 'SSL database staging wajib aktif.');
  requireCheck(Boolean(local.DATABASE_URL), '.env pembanding harus memiliki DATABASE_URL.');
  requireCheck(identity(local.DATABASE_URL) !== identity(staging.DATABASE_URL), 'Database staging sama dengan .env; pengujian ditolak.');
  requireCheck(staging.JWT_SECRET?.length >= 32 && staging.JWT_SECRET !== local.JWT_SECRET, 'JWT secret staging harus khusus dan minimal 32 karakter.');
}
export function fixture(runId) {
  requireCheck(RUN_ID.test(runId), 'Run ID tidak valid.');
  return { id: runId, name: `STAGING-WRITE-TEST ${runId}`, email: `staging-write+${runId}@example.test` };
}

// Cleanup uses both an unguessable ID and exact fixture markers, never a date range
// or the existing owner's records. FK constraints make unexpected references fail closed.
export async function cleanupFixture(db, runId) {
  const f = fixture(runId);
  await db.query('BEGIN');
  try {
    const users = (await db.query('SELECT full_name,email FROM users WHERE id=$1 FOR UPDATE', [f.id])).rows;
    const products = (await db.query('SELECT name FROM products WHERE id=$1 FOR UPDATE', [f.id])).rows;
    requireCheck(!users.length || (users[0].full_name === f.name && users[0].email === f.email), 'Marker akun berbeda; cleanup dibatalkan.');
    requireCheck(!products.length || products[0].name === f.name, 'Marker produk berbeda; cleanup dibatalkan.');
    // The temporary user also owns import logs, including requests whose responses were lost.
    if (users.length) {
      await db.query('DELETE FROM daily_sales WHERE created_by=$1 AND product_id=$1', [f.id]);
      await db.query('DELETE FROM sales_imports WHERE uploaded_by=$1', [f.id]);
    }
    if (products.length) await db.query('DELETE FROM products WHERE id=$1 AND name=$2', [f.id, f.name]);
    if (users.length) await db.query('DELETE FROM users WHERE id=$1 AND email=$2', [f.id, f.email]);
    const remaining = (await db.query(`SELECT
      (SELECT count(*) FROM users WHERE id=$1) +
      (SELECT count(*) FROM products WHERE id=$1) +
      (SELECT count(*) FROM daily_sales WHERE created_by=$1 OR product_id=$1) +
      (SELECT count(*) FROM sales_imports WHERE uploaded_by=$1) AS n`, [f.id])).rows[0];
    requireCheck(Number(remaining.n) === 0, 'Masih ada data fixture; cleanup dibatalkan.');
    await db.query('COMMIT');
  } catch (error) { await db.query('ROLLBACK').catch(() => {}); throw error; }
}

export async function runWriteSuite({ db, secret, runId, fetchImpl = globalThis.fetch, signal, log = console.log }) {
  const f = fixture(runId);
  let token, passed = 0;
  const check = async (label, action) => {
    signal?.throwIfAborted();
    try { await action(); }
    catch (error) { throw new StagingCheckError(`${label}: ${safeError(error)}`); }
    passed++; log(`PASS ${label}`);
  };
  async function request(path, { method = 'GET', body, form } = {}, status = 200, errorCode) {
    signal?.throwIfAborted();
    const response = await fetchImpl(`${STAGING_BASE}${path}`, {
      method, redirect: 'error',
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(30000)]) : AbortSignal.timeout(30000),
      headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
      ...(form ? { body: form } : body ? { body: JSON.stringify(body) } : {}),
    });
    requireCheck(response.status === status, `${method} ${path.split('?')[0]}: HTTP ${response.status}, seharusnya ${status}.`);
    if (status === 204) { await response.arrayBuffer(); return; }
    let result;
    try { result = await response.json(); } catch { throw new StagingCheckError('Respons API bukan JSON.'); }
    requireCheck(result.success === (status < 400) && result.meta?.request_id && response.headers.get('x-request-id') === result.meta.request_id, 'Envelope/request ID API tidak sesuai.');
    if (errorCode) requireCheck(result.error?.code === errorCode, `Kode error seharusnya ${errorCode}.`);
    return result;
  }
  const range = `product_id=${f.id}&date_from=2000-01-01&date_to=2000-01-06`;
  const list = () => request(`/sales?${range}&limit=100`);
  const upload = (name, content) => { const form = new FormData(); form.set('file', new Blob([content]), `staging-${runId}-${name}`); return form; };
  const csv = rows => [HEADERS, ...rows].map(row => row.join(',')).join('\n');
  await check('health v1.3', async () => {
    const r = await request('/health');
    requireCheck(r.data?.service === 'bananettes-api' && r.data?.version === '1.3.0' && r.data?.status === 'ok', 'Layanan/versi API tidak sesuai.');
  });
  await check('database readiness', async () => requireCheck((await request('/health/ready')).data?.database === 'ok', 'Database API belum siap.'));
  await check('temporary account and product match the staging API', async () => {
    const password = randomBytes(24).toString('hex'), hash = await bcrypt.hash(password, 10);
    signal?.throwIfAborted();
    await db.query('BEGIN');
    try {
      await db.query('INSERT INTO users(id,full_name,email,password_hash) VALUES($1,$2,$3,$4)', [f.id, f.name, f.email, hash]);
      await db.query("INSERT INTO products(id,name,unit_label) VALUES($1,$2,'pcs')", [f.id, f.name]);
      await db.query('COMMIT');
    } catch (error) { await db.query('ROLLBACK').catch(() => {}); throw error; }
    const login = await request('/auth/login', { method: 'POST', body: { email: f.email, password } });
    let claims;
    try { claims = jwt.verify(login.data?.access_token, secret, { algorithms: ['HS256'] }); }
    catch { throw new StagingCheckError('Token tidak ditandatangani secret staging; tes tulis dihentikan.'); }
    requireCheck(claims.sub === f.id, 'Akun API berbeda dari fixture staging.');
    token = login.data.access_token;
    const product = (await request(`/products/${f.id}`)).data;
    requireCheck(product.id === f.id && product.name === f.name, 'API dan koneksi langsung tidak menunjuk fixture database yang sama.');
  });
  const input = { product_id: f.id, sale_date: '2000-01-01', quantity_sold: 4, total_amount: '100.25' };
  let sale;
  await check('POST sale with unknown production and exact money', async () => {
    sale = (await request('/sales', { method: 'POST', body: input }, 201)).data;
    requireCheck(sale.product_id === f.id && sale.quantity_produced === null && sale.waste_quantity === null && sale.total_amount === '100.25', 'Penjualan nullable/desimal tidak sesuai.');
    requireCheck(typeof sale.id === 'string' && /^[0-9a-f-]{36}$/.test(sale.id), 'ID penjualan tidak valid.');
    const owned = await db.query('SELECT id FROM daily_sales WHERE id=$1 AND created_by=$2 AND product_id=$2', [sale.id, f.id]);
    requireCheck(owned.rows.length === 1, 'ID respons bukan penjualan milik run ini; PATCH/DELETE dibatalkan.');
  });
  await check('duplicate sale rejected without an extra row', async () => {
    await request('/sales', { method: 'POST', body: input }, 409, 'DUPLICATE_SALE');
    requireCheck((await list()).meta.total === 1, 'Duplikat menambah baris.');
  });
  const salePath = `/sales/${sale.id}`;
  await check('PATCH records production and calculates waste', async () => {
    const r = (await request(salePath, { method: 'PATCH', body: { quantity_produced: 6 } })).data;
    requireCheck(r.quantity_produced === 6 && r.waste_quantity === 2, 'Produksi/sisa setelah PATCH tidak sesuai.');
  });
  await check('PATCH preserves omitted production', async () => {
    const r = (await request(salePath, { method: 'PATCH', body: { total_amount: '101.50' } })).data;
    requireCheck(r.quantity_produced === 6 && r.total_amount === '101.50', 'PATCH mengubah produksi yang tidak dikirim.');
  });
  await check('invalid PATCH rejected without changing stored values', async () => {
    await request(salePath, { method: 'PATCH', body: { quantity_produced: 3 } }, 400, 'VALIDATION_FAILED');
    const r = (await request(salePath)).data;
    requireCheck(r.quantity_produced === 6 && r.total_amount === '101.50', 'PATCH invalid mengubah data.');
  });
  await check('PATCH clears production to null', async () => {
    const r = (await request(salePath, { method: 'PATCH', body: { quantity_produced: null } })).data;
    requireCheck(r.quantity_produced === null && r.waste_quantity === null, 'Pengosongan produksi gagal.');
  });
  await check('mixed-validity CSV leaves no sales and records rejected audit', async () => {
    const form = upload('invalid.csv', csv([['2000-01-05', f.name, 2, '20.25', ''], ['2000-01-06', f.name, 5, '50', 2]]));
    const result = await request('/sales/imports', { method: 'POST', form }, 400, 'IMPORT_VALIDATION_FAILED');
    requireCheck((await list()).meta.total === 1, 'Impor invalid menyisakan penjualan.');
    const audit = (await db.query('SELECT status,inserted_rows FROM sales_imports WHERE id=$1 AND uploaded_by=$2', [result.meta.import_id, f.id])).rows[0];
    requireCheck(audit?.status === 'rejected' && audit.inserted_rows === 0, 'Audit penolakan impor tidak sesuai.');
  });
  await check('CSV import preserves blank production', async () => {
    const r = await request('/sales/imports', { method: 'POST', form: upload('valid.csv', csv([['2000-01-02', f.name, 2, '20.25', '']])) }, 201);
    requireCheck(r.data.inserted_rows === 1, 'Jumlah baris CSV tidak sesuai.');
    const row = (await list()).data.find(s => s.sale_date === '2000-01-02');
    requireCheck(row?.quantity_produced === null && row.total_amount === '20.25', 'Produksi CSV kosong tidak dipertahankan.');
  });
  await check('XLSX import preserves recorded zero', async () => {
    await request('/sales/imports', { method: 'POST', form: upload('zero.xlsx', makeWorkbook([{ name: 'Penjualan', rows: [HEADERS, ['2000-01-03', f.name, 0, '0.00', 0]] }])) }, 201);
    const row = (await list()).data.find(s => s.sale_date === '2000-01-03');
    requireCheck(row?.quantity_produced === 0 && row.waste_quantity === 0, 'Produksi nol XLSX tidak dipertahankan.');
  });
  await check('XLSX import accepts omitted trailing production', async () => {
    await request('/sales/imports', { method: 'POST', form: upload('blank.xlsx', makeWorkbook([{ name: 'Penjualan', rows: [HEADERS, ['2000-01-04', f.name, 3, '30.50']] }])) }, 201);
    const row = (await list()).data.find(s => s.sale_date === '2000-01-04');
    requireCheck(row?.quantity_produced === null && row.waste_quantity === null, 'Produksi kosong XLSX tidak dipertahankan.');
  });
  await check('duplicate import rejected without extra rows', async () => {
    await request('/sales/imports', { method: 'POST', form: upload('duplicate.csv', csv([['2000-01-02', f.name, 2, '20.25', '']])) }, 400, 'IMPORT_VALIDATION_FAILED');
    requireCheck((await list()).meta.total === 4, 'Duplikat impor mengubah jumlah baris.');
  });
  await check('dashboard totals and production coverage reflect HTTP writes', async () => {
    const d = (await request(`/dashboard/summary?${range}`)).data;
    requireCheck(d.total_sold === 9 && d.total_revenue === '152.25' && d.recorded_entries === 4, 'Total dashboard tidak sesuai data uji.');
    requireCheck(d.production_missing_entries === 3 && d.production_recorded_entries === 1 && d.total_produced === null && d.total_waste === null, 'Kelengkapan produksi dashboard tidak sesuai.');
  });
  await check('DELETE removes only the selected test sale', async () => {
    await request(salePath, { method: 'DELETE' }, 204);
    await request(salePath, {}, 404, 'NOT_FOUND');
    requireCheck((await list()).meta.total === 3, 'DELETE mengubah baris lain.');
  });
  token = undefined;
  return passed;
}
