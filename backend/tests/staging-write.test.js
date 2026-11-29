import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture, STAGING_BASE, identity, validateStaging, safeError, withFreshConnection } from '../tools/staging-write-suite.js';
const staging = {
  DATABASE_URL: 'postgresql://test:secret@ep-stage.neon.tech/stage?sslmode=require',
  DATABASE_URL_POOLED: 'postgresql://test:secret@ep-stage-pooler.neon.tech/stage?sslmode=require',
  JWT_SECRET: 'stage-only-secret-at-least-32-characters',
};
const local = { DATABASE_URL: 'postgresql://test:secret@ep-primary-pooler.neon.tech/main?sslmode=require', JWT_SECRET: 'primary-only-secret-at-least-32-characters' };
test('staging write guards accept isolated direct/pooled connections', () => {
  validateStaging(staging, local, STAGING_BASE);
  assert.equal(identity(staging.DATABASE_URL), identity(staging.DATABASE_URL_POOLED));
});
for (const base of ['http://bananettes-spk-api-staging.vercel.app/api/v1', 'https://backend-lac-iota-44.vercel.app/api/v1', `${STAGING_BASE}.evil.invalid`, `${STAGING_BASE}/`, `${STAGING_BASE}?next=elsewhere`]) {
  test(`staging write rejects target override ${base}`, () => assert.throws(() => validateStaging(staging, local, base), /Target selain staging/));
}
test('staging write rejects same database despite credentials, SSL or pooler differences', () => {
  assert.throws(() => validateStaging(staging, { ...local, DATABASE_URL: 'postgresql://other:different@ep-stage-pooler.neon.tech/stage?sslmode=verify-full' }), /Database staging sama/);
});
test('staging write rejects missing comparison, mismatched pool, missing SSL and shared JWT', () => {
  assert.throws(() => validateStaging(staging, {}), /pembanding/);
  assert.throws(() => validateStaging({ ...staging, DATABASE_URL_POOLED: local.DATABASE_URL }, local), /berbeda/);
  assert.throws(() => validateStaging({ ...staging, DATABASE_URL: staging.DATABASE_URL.replace('?sslmode=require', '') }, local), /SSL/);
  assert.throws(() => validateStaging({ ...staging, JWT_SECRET: local.JWT_SECRET }, local), /JWT/);
});
test('recovery identifiers cannot address arbitrary files or arbitrary product names', () => {
  for (const id of ['../.env', 'main', '123', '../../secrets']) assert.throws(() => fixture(id), /Run ID/);
  const id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  assert.equal(fixture(id).name, `STAGING-WRITE-TEST ${id}`);
});
test('diagnostics retain nested network codes without exposing external messages or credentials', () => {
  const secret = 'postgresql://owner:do-not-print@private.example/db';
  const error = new TypeError(secret, { cause: Object.assign(new Error(secret), { code: 'ECONNRESET' }) });
  assert.match(safeError(error), /TypeError.*ECONNRESET/);
  assert(!safeError(error).includes(secret));
  assert(!safeError({ name: secret, code: secret, message: secret }).includes(secret));
  assert.match(safeError({ code: '23503', detail: secret }), /23503/);
  assert.match(safeError(new Error('Connection terminated unexpectedly')), /koneksi database terputus/);
});
test('failed operation closes its client and cleanup gets a newly connected client', async () => {
  const events = [], failure = new Error('connection lost');
  let next = 0;
  const create = () => {
    const id = ++next;
    return { id, async connect() { events.push(`connect ${id}`); }, async end() { events.push(`end ${id}`); } };
  };
  await assert.rejects(withFreshConnection(create, async () => { throw failure; }), error => error === failure);
  assert.equal(await withFreshConnection(create, async client => client.id), 2);
  assert.deepEqual(events, ['connect 1', 'end 1', 'connect 2', 'end 2']);
});
test('failed cleanup connection is closed without running cleanup queries', async () => {
  let closed = false, invoked = false;
  await assert.rejects(withFreshConnection(() => ({
    async connect() { throw new Error('offline'); }, async end() { closed = true; },
  }), async () => { invoked = true; }), /offline/);
  assert.equal(closed, true);
  assert.equal(invoked, false);
});
