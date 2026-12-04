import test from 'node:test';
import assert from 'node:assert/strict';
import { backupConnectionEnv } from '../tools/backup-connection.js';

test('backup sends an explicit remote target to libpq, not a URI in PGDATABASE', () => {
  const env = backupConnectionEnv('postgresql://owner:p%40ss%3Aword@staging.example:5433/app?sslmode=require&channel_binding=require', {});
  assert.equal(env.PGHOST, 'staging.example');
  assert.equal(env.PGPORT, '5433');
  assert.equal(env.PGDATABASE, 'app');
  assert.equal(env.PGUSER, 'owner');
  assert.equal(env.PGPASSWORD, 'p@ss:word');
  assert.equal(env.PGSSLMODE, 'require');
  assert.equal(env.PGCHANNELBINDING, 'require');
});

test('inherited libpq overrides cannot redirect a staging backup', () => {
  const env = backupConnectionEnv('postgres://owner:secret@staging.example/app', {
    PATH: '/bin', PGHOSTADDR: '127.0.0.1', PGSERVICE: 'production',
    PGHOST: 'localhost', PGDATABASE: 'wrong', PGSSLMODE: 'disable',
  });
  assert.equal(env.PATH, '/bin');
  assert.equal(env.PGHOSTADDR, undefined);
  assert.equal(env.PGSERVICE, undefined);
  assert.equal(env.PGDATABASE, 'app');
  assert.equal(env.PGHOST, 'staging.example');
  assert.equal(env.PGSSLMODE, 'verify-full');
  assert.equal(env.PGPORT, '5432');
});

test('backup rejects malformed targets and unsupported routing options without leaking secrets', () => {
  for (const url of ['secret', 'https://owner:secret@staging.example/app',
    'postgres://owner:secret@staging.example/',
    'postgres://owner:secret@staging.example/app?host=other',
    'postgres://owner:secret%ZZ@staging.example/app']) {
    assert.throws(() => backupConnectionEnv(url, {}), (error) => !error.message.includes('secret'));
  }
});
