import test from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import createApplication from '../src/api/app.js';
import { parseTenantDatabases } from '../src/api/config.js';
import { insertNewAccount, readExtraAccount } from '../tools/akun.js';
import { dummySales, keepDsOnly, replaceWithDummy } from '../tools/data-uji.js';
import { config, ownerId, inject } from './helpers.js';

const MAIN = 'postgresql://u:p@ep-main.ap-southeast-1.aws.neon.tech/neondb?sslmode=verify-full';
const TEAM = 'postgresql://u:p@ep-team.ap-southeast-1.aws.neon.tech/neondb?sslmode=verify-full';
const DEMO = 'postgresql://u:p@ep-demo-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require';
const teamId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const users = {
  [ownerId]: { id: ownerId, full_name: 'Pemilik', email: 'pemilik@contoh.id', is_active: true, token_version: 0 },
  [teamId]: { id: teamId, full_name: 'Tim', email: 'Tim@Contoh.id ', is_active: true, token_version: 0 },
};

test('TENANT_DATABASES: email dinormalisasi, database wajib berbeda, pesan tanpa URL', () => {
  const map = parseTenantDatabases(JSON.stringify({ ' Tim@Contoh.id ': TEAM, 'asesor@contoh.id': DEMO }), MAIN);
  assert.deepEqual([...map.keys()], ['tim@contoh.id', 'asesor@contoh.id']);
  assert.equal(parseTenantDatabases('', MAIN).size, 0);
  const pooledMain = MAIN.replace('ep-main.', 'ep-main-pooler.');
  for (const raw of [
    JSON.stringify({ 'tim@contoh.id': pooledMain }),
    JSON.stringify({ 'tim@contoh.id': TEAM, 'asesor@contoh.id': TEAM }),
    JSON.stringify({ 'bukan-email': TEAM }),
    JSON.stringify({ 'tim@contoh.id': 'https://contoh.id/db' }),
    JSON.stringify([TEAM]),
    '{rusak',
  ]) {
    assert.throws(() => parseTenantDatabases(raw, MAIN), (e) => !e.message.includes('neon.tech') && !e.message.includes('u:p'));
  }
});

function fakeDb(name, log) {
  const query = async (sql, values) => {
    log.push([name, sql.replace(/\s+/g, ' ').slice(0, 40)]);
    if (sql.startsWith('SELECT id,full_name,email,is_active,token_version')) return { rows: [users[values[0]]] };
    if (sql.startsWith('SELECT count(*)')) return { rows: [{ n: '0' }] };
    return { rows: [], rowCount: 0 };
  };
  return { query, connect: async () => ({ query, release() {} }) };
}

test('data akun di TENANT_DATABASES dibaca dari database sendiri; pemilik tetap di database utama', async () => {
  const log = [];
  const app = createApplication({
    db: fakeDb('utama', log),
    tenants: new Map([['tim@contoh.id', fakeDb('tim', log)]]),
    config,
    limits: false,
    ai: { post: async () => assert.fail() },
  });
  const call = async (sub) => {
    log.length = 0;
    const token = jwt.sign({ token_version: 0 }, config.jwtSecret, { subject: sub, expiresIn: '1h', algorithm: 'HS256' });
    const res = await inject(app, { path: '/api/v1/sales', headers: { Authorization: `Bearer ${token}` } });
    assert.equal(res.status, 200);
    return log.filter(([, sql]) => sql.includes('daily_sales')).map(([db]) => db);
  };
  assert.deepEqual([...new Set(await call(ownerId))], ['utama']);
  assert.deepEqual([...new Set(await call(teamId))], ['tim']);
  assert.ok(log.some(([db, sql]) => db === 'utama' && sql.startsWith('SELECT id,full_name')), 'autentikasi tetap di database utama');
});

test('akun asesor dan publik: wajib lengkap, email berbeda, hanya INSERT nonaktif tanpa mengubah akun lama', async () => {
  const env = {
    SEED_ASSESSOR_NAME: 'Asesor', SEED_ASSESSOR_EMAIL: 'Asesor@Contoh.id', SEED_ASSESSOR_PASSWORD: 'rahasia-asesor',
    SEED_PUBLIC_NAME: 'Demo', SEED_PUBLIC_EMAIL: 'demo@contoh.id', SEED_PUBLIC_PASSWORD: 'demo-publik', SEED_OWNER_EMAIL: 'pemilik@contoh.id', SEED_TEAM_EMAIL: 'tim@contoh.id',
  };
  assert.equal(readExtraAccount(env, 'asesor').email, 'asesor@contoh.id');
  assert.equal(readExtraAccount(env, 'publik').email, 'demo@contoh.id');
  assert.throws(() => readExtraAccount({ ...env, SEED_ASSESSOR_EMAIL: 'Pemilik@contoh.id' }, 'asesor'), /berbeda/);
  assert.throws(() => readExtraAccount({ ...env, SEED_PUBLIC_EMAIL: 'tim@contoh.id' }, 'publik'), /berbeda/);
  assert.throws(() => readExtraAccount({ ...env, SEED_PUBLIC_EMAIL: 'asesor@contoh.id' }, 'publik'), /berbeda/);
  assert.throws(() => readExtraAccount({ SEED_ASSESSOR_EMAIL: 'a@b.c' }, 'asesor'), /SEED_ASSESSOR_NAME/);
  assert.throws(() => readExtraAccount(env, 'pemilik'), /Jenis akun/);
  const sqls = [];
  const client = (rows) => ({ query: async (sql, values) => { sqls.push([sql, values]); return { rows }; } });
  assert.equal(await insertNewAccount(client([{ id: 'x' }]), readExtraAccount(env, 'publik'), 'hash', false), 'x');
  assert.match(sqls[0][0], /ON CONFLICT \(lower\(btrim\(email\)\)\) DO NOTHING/);
  assert.doesNotMatch(sqls[0][0], /UPDATE|token_version/);
  assert.equal(sqls[0][1][3], false, 'akun dibuat nonaktif');
  await assert.rejects(insertNewAccount(client([]), readExtraAccount(env, 'asesor'), 'hash', false), /tidak diubah/);
});

test('data dummy publik: 60 hari lengkap per produk, berakhir kemarin, deterministik, tidak menyentuh users', async () => {
  const products = [{ id: 'p1' }, { id: 'p2' }, { id: 'p3' }];
  const rows = dummySales(products, '2026-12-19');
  assert.equal(rows.length, 180);
  assert.deepEqual([rows[0].sale_date, rows.at(-1).sale_date], ['2026-10-21', '2026-12-19']);
  assert.ok(rows.every((r) => r.quantity_sold >= 0 && r.quantity_produced >= r.quantity_sold && r.total_amount > 0));
  assert.deepEqual(rows, dummySales(products, '2026-12-19'));
  const sqls = [];
  const db = { connect: async () => ({ query: async (sql, values) => { sqls.push([sql.replace(/\s+/g, ' '), values]); return sql.startsWith('SELECT id FROM products') ? { rows: products } : { rows: [], rowCount: 2 }; }, release() {} }) };
  const result = await replaceWithDummy(db, 'user-publik', 'Asia/Makassar');
  assert.equal(result.dummy_rows, 180);
  const insert = sqls.find(([sql]) => sql.startsWith('INSERT INTO daily_sales'));
  assert.equal(insert[1][5], 'user-publik');
  assert.ok(!sqls.some(([sql]) => /users/.test(sql)));
});

test('siapkan database akun: hanya satu unggahan DS 390/181 tersisa, batal bila tidak tepat satu atau sisa tidak sesuai', async () => {
  const run = async (groups, left) => {
    const sqls = [];
    const db = {
      connect: async () => ({
        query: async (sql, values) => {
          sqls.push([sql.replace(/\s+/g, ' '), values]);
          if (sql.startsWith('SELECT import_id')) return { rows: groups };
          return sql.startsWith('SELECT count(*)') ? { rows: [left] } : { rows: [], rowCount: 1 };
        },
        release() {},
      }),
    };
    try {
      return { result: await keepDsOnly(db), sqls };
    } catch (error) {
      return { error, sqls };
    }
  };
  const ok = await run([{ import_id: 'ds-utama' }], { rows: 390, inferred_zero: 181 });
  assert.equal(ok.result.ds_rows, 390);
  const del = ok.sqls.find(([sql]) => sql.startsWith('DELETE FROM daily_sales'));
  assert.match(del[0], /import_id IS DISTINCT FROM \$1/);
  assert.deepEqual(del[1], ['ds-utama']);
  assert.ok(!ok.sqls.some(([sql]) => /DELETE FROM users|UPDATE users/.test(sql)));
  for (const groups of [[], [{ import_id: 'a' }, { import_id: 'b' }]]) {
    const none = await run(groups, { rows: 390, inferred_zero: 181 });
    assert.match(none.error.message, /harus tepat 1/);
    assert.ok(!none.sqls.some(([sql]) => sql.startsWith('DELETE')), 'tidak ada yang dihapus');
  }
  const bad = await run([{ import_id: 'ds-utama' }], { rows: 393, inferred_zero: 183 });
  assert.match(bad.error.message, /Dibatalkan/);
  assert.ok(bad.sqls.some(([sql]) => sql === 'ROLLBACK'));
});

test('semua endpoint data untuk akun terpisah tidak menyentuh data database utama', async () => {
  const log = [];
  const app = createApplication({
    db: fakeDb('utama', log),
    tenants: new Map([['tim@contoh.id', fakeDb('tim', log)]]),
    config,
    limits: false,
    ai: { post: async () => assert.fail('AE tidak dipanggil'), warm: () => null },
  });
  const token = jwt.sign({ token_version: 0 }, config.jwtSecret, { subject: teamId, expiresIn: '1h', algorithm: 'HS256' });
  const id = '11111111-1111-4111-8111-111111111111';
  const paths = ['/products', `/products/${id}`, '/sales', `/sales/${id}`, '/sales/template', '/predictions', `/predictions/${id}`, '/predictions/readiness',
    ...['summary', 'sales-trend', 'waste', 'top-products', 'prediction-evaluation', 'last-update'].map((p) => `/dashboard/${p}`)];
  for (const path of paths) {
    log.length = 0;
    await inject(app, { path: `/api/v1${path}`, headers: { Authorization: `Bearer ${token}` } });
    const main = log.filter(([db]) => db === 'utama').map(([, sql]) => sql);
    assert.ok(main.every((sql) => sql.startsWith('SELECT id,full_name,email')), `${path} menyentuh database utama: ${main}`);
    assert.ok(log.some(([db]) => db === 'tim'), `${path} tidak memakai database akun`);
  }
  for (const [method, path] of [['PATCH', `/sales/${id}`], ['DELETE', `/sales/${id}`], ['POST', '/predictions']]) {
    log.length = 0;
    await inject(app, { method, path: `/api/v1${path}`, body: method === 'PATCH' ? { quantity_sold: 1 } : method === 'POST' ? {} : undefined, headers: { Authorization: `Bearer ${token}` } });
    const main = log.filter(([db]) => db === 'utama').map(([, sql]) => sql);
    assert.ok(main.every((sql) => sql.startsWith('SELECT id,full_name,email')), `${method} ${path} menyentuh database utama: ${main}`);
  }
});
