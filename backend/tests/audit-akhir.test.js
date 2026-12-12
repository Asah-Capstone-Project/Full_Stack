import test from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import createApplication from '../src/api/app.js';
import { transaction } from '../src/api/core.js';
import { AiClient, WARMUP_INTERVAL_MS } from '../src/api/ai.js';
import { readSeedAccounts } from '../tools/akun.js';
import { config, ownerId, inject } from './helpers.js';

const owner = { SEED_OWNER_NAME: 'Pemilik', SEED_OWNER_EMAIL: 'Pemilik@Contoh.id', SEED_OWNER_PASSWORD: 'rahasia-pemilik' };
const team = { SEED_TEAM_NAME: 'Tim Penguji', SEED_TEAM_EMAIL: 'tim@contoh.id', SEED_TEAM_PASSWORD: 'rahasia-tim1' };

test('seed accounts: owner wajib, tim opsional, email berbeda, status aktif eksplisit', () => {
  const only = readSeedAccounts(owner);
  assert.equal(only.team, null);
  assert.equal(only.owner.email, 'pemilik@contoh.id');
  assert.equal(readSeedAccounts({ ...owner, ...team }).team.active, true);
  assert.equal(readSeedAccounts({ ...owner, ...team, SEED_TEAM_ACTIVE: 'false' }).team.active, false);
  assert.throws(() => readSeedAccounts({ ...owner, SEED_TEAM_EMAIL: 'tim@contoh.id' }), /SEED_TEAM_NAME/);
  assert.throws(() => readSeedAccounts({ ...owner, ...team, SEED_TEAM_EMAIL: 'pemilik@contoh.id' }), /berbeda/);
  assert.throws(() => readSeedAccounts({ ...owner, ...team, SEED_TEAM_ACTIVE: 'ya' }), /true atau false/);
  assert.throws(() => readSeedAccounts({ SEED_OWNER_EMAIL: 'a@b.c' }), /SEED_OWNER_NAME/);
});

test('warmup AE: nonaktif tanpa HTTPS, satu kali per interval, error tidak dilempar', async () => {
  const calls = [];
  const logs = [];
  const off = new AiClient({ ...config.ai, warmup: false }, async () => assert.fail('tidak boleh dipanggil'));
  assert.equal(off.warm(), null);
  const ai = new AiClient(
    { ...config.ai, warmup: true },
    async (url, init) => {
      calls.push([url, init.method, init.headers]);
      if (calls.length === 2) throw Object.assign(new Error('lambat'), { name: 'TimeoutError' });
      return new Response('{}', { status: 503 });
    },
    (...args) => logs.push(args.join(' ')),
  );
  await ai.warm(1000);
  assert.equal(ai.warm(1000 + WARMUP_INTERVAL_MS - 1), null);
  await ai.warm(1000 + WARMUP_INTERVAL_MS);
  assert.deepEqual(calls.map(([url, method]) => [url, method]), [
    ['http://ai.test/health', 'GET'],
    ['http://ai.test/health', 'GET'],
  ]);
  assert.equal(calls[0][2], undefined, 'API key tidak dikirim ke /health');
  assert.deepEqual(logs, ['AE /health HTTP 503 warmup', 'AE /health timeout warmup']);
});

function fakeDb(user) {
  return {
    query: async (sql) => {
      if (sql.startsWith('SELECT * FROM users')) return { rows: [user] };
      if (sql.startsWith('SELECT id,full_name,email,is_active,token_version')) return { rows: [user] };
      if (sql.includes('min(sale_date)')) return { rows: [{ first_sale_date: null, last_sale_date: null, last_sale_recorded_at: null, total_entries: 0 }] };
      return { rows: [], rowCount: 0 };
    },
  };
}

test('login: hanya percobaan gagal yang dihitung batas 5 kali', async () => {
  const user = { id: ownerId, full_name: 'Pemilik', email: 'pemilik@contoh.id', password_hash: await bcrypt.hash('kata-sandi-benar', 4), is_active: true, token_version: 0 };
  const app = createApplication({ db: fakeDb(user), config, ai: { post: async () => assert.fail() } });
  const login = (password) => inject(app, { path: '/api/v1/auth/login', method: 'POST', body: { email: user.email, password } });
  for (let i = 0; i < 7; i++) assert.equal((await login('kata-sandi-benar')).status, 200);
  for (let i = 0; i < 5; i++) assert.equal((await login('kata-sandi-salah')).status, 401);
  const blocked = await login('kata-sandi-salah');
  assert.equal(blocked.status, 429);
  assert.equal(blocked.json.error.code, 'RATE_LIMITED');
});

test('last-update memicu warmup AE tanpa menunggu, dan log durasi hanya di production', async () => {
  const user = { id: ownerId, full_name: 'Pemilik', email: 'pemilik@contoh.id', is_active: true, token_version: 0 };
  let warmed = 0;
  const ai = { post: async () => assert.fail(), warm: () => { warmed++; return new Promise(() => {}); } };
  const token = jwt.sign({ token_version: 0 }, config.jwtSecret, { subject: ownerId, expiresIn: '1h', algorithm: 'HS256' });
  const lines = [];
  const original = console.log;
  console.log = (line) => lines.push(line);
  try {
    const app = createApplication({ db: fakeDb(user), config: { ...config, env: 'production' }, ai, limits: false });
    const res = await inject(app, { path: '/api/v1/dashboard/last-update?x=rahasia', headers: { Authorization: `Bearer ${token}` } });
    assert.equal(res.status, 200);
    assert.equal(warmed, 1);
    await inject(createApplication({ db: fakeDb(user), config, ai, limits: false }), { path: '/api/v1/health' });
  } finally {
    console.log = original;
  }
  assert.equal(lines.length, 1);
  assert.match(lines[0], /^API GET \/api\/v1\/dashboard\/last-update 200 \d+ms req_[0-9a-f-]{36}$/);
});

test('transaction: koneksi yang gagal ROLLBACK dibuang dan error asli tetap dilaporkan', async () => {
  const released = [];
  const client = (failRollback) => ({
    query: async (sql) => { if (sql === 'ROLLBACK' && failRollback) throw new Error('soket putus'); return { rows: [] }; },
    release: (broken) => released.push(broken),
  });
  for (const failRollback of [false, true]) {
    const db = { connect: async () => client(failRollback) };
    await assert.rejects(transaction(db, async () => { throw new Error('asli'); }), /asli/);
  }
  assert.deepEqual(released, [false, true]);
});
