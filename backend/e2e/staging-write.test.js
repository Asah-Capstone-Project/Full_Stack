import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { startHarness } from './harness.js';
import { STAGING_BASE, fixture, runWriteSuite, cleanupFixture, withFreshConnection } from '../tools/staging-write-suite.js';

test('staging write runner against real local HTTP and PostgreSQL', { timeout: 90000 }, async t => {
  const { db, base, jwtSecret } = await startHarness(t);
  const owner = (await db.query('SELECT id FROM users LIMIT 1')).rows[0];
  const product = (await db.query('SELECT id FROM products LIMIT 1')).rows[0];
  const sentinel = (await db.query(`INSERT INTO daily_sales(product_id,sale_date,quantity_sold,total_amount,quantity_produced,created_by)
    VALUES($1,'2000-01-01',7,123.45,9,$2) RETURNING id`, [product.id, owner.id])).rows[0];
  const localFetch = (url, options) => {
    assert(url.startsWith(`${STAGING_BASE}/`));
    assert.equal(options.redirect, 'error');
    return fetch(base + url.slice(STAGING_BASE.length), options);
  };
  const assertClean = async id => {
    const r = (await db.query(`SELECT
      (SELECT count(*) FROM users WHERE id=$1) + (SELECT count(*) FROM products WHERE id=$1) +
      (SELECT count(*) FROM daily_sales WHERE created_by=$1 OR product_id=$1) +
      (SELECT count(*) FROM backend_archive.sales_imports WHERE uploaded_by=$1) AS n`, [id])).rows[0];
    assert.equal(Number(r.n), 0);
    const kept = (await db.query('SELECT quantity_sold,total_amount,quantity_produced FROM daily_sales WHERE id=$1', [sentinel.id])).rows[0];
    assert.deepEqual(kept, { quantity_sold: 7, total_amount: '123.45', quantity_produced: 9 });
  };
  await t.test('all 16 API checks pass and cleanup preserves unrelated owner, products and sales', async () => {
    const id = randomUUID();
    try { assert.equal(await runWriteSuite({ db, secret: jwtSecret, runId: id, fetchImpl: localFetch, log() {} }), 16); }
    finally { await cleanupFixture(db, id); }
    await assertClean(id);
    await cleanupFixture(db, id); // Recovery can be repeated safely.
    await assertClean(id);
  });
  await t.test('lost response after successful INSERT still permits complete cleanup', async () => {
    const id = randomUUID();
    const lostResponse = async (url, options) => {
      const response = await localFetch(url, options);
      if (url.endsWith('/sales') && options.method === 'POST') { await response.text(); throw new TypeError('Simulated connection loss'); }
      return response;
    };
    try {
      await assert.rejects(runWriteSuite({ db, secret: jwtSecret, runId: id, fetchImpl: lostResponse, log() {} }), /POST sale.*TypeError/);
      assert.equal(Number((await db.query('SELECT count(*) AS n FROM daily_sales WHERE created_by=$1', [id])).rows[0].n), 1);
    } finally { await cleanupFixture(db, id); }
    await assertClean(id);
  });
  await t.test('foreign sale ID in a broken API response never causes PATCH or DELETE of that ID', async () => {
    const id = randomUUID();
    const alteredResponse = async (url, options) => {
      assert(!url.endsWith(`/sales/${sentinel.id}`));
      const response = await localFetch(url, options);
      if (url.endsWith('/sales') && options.method === 'POST') {
        const body = await response.json(); body.data.id = sentinel.id;
        return new Response(JSON.stringify(body), { status: response.status, headers: response.headers });
      }
      return response;
    };
    try { await assert.rejects(runWriteSuite({ db, secret: jwtSecret, runId: id, fetchImpl: alteredResponse, log() {} }), /bukan penjualan milik run/); }
    finally { await cleanupFixture(db, id); }
    await assertClean(id);
  });
  await t.test('cleanup refuses mismatched markers and rolls back without deleting existing data', async () => {
    const id = randomUUID();
    await db.query('INSERT INTO products(id,name) VALUES($1,$2)', [id, 'Unrelated fixture for marker check']);
    await assert.rejects(cleanupFixture(db, id), /Marker produk berbeda/);
    assert.equal((await db.query('SELECT id FROM products WHERE id=$1', [id])).rows.length, 1);
    await db.query('UPDATE products SET name=$2 WHERE id=$1', [id, fixture(id).name]);
    await cleanupFixture(db, id);
    await assertClean(id);
  });
  await t.test('cleanup reconnects after the fixture connection has closed', async () => {
    const id = randomUUID();
    const createClient = () => new pg.Client(db.connectionParameters);
    try {
      await assert.rejects(withFreshConnection(createClient, async client => {
        await client.query('INSERT INTO products(id,name) VALUES($1,$2)', [id, fixture(id).name]);
        await client.end();
        throw new Error('Simulated closed connection');
      }), /Simulated closed connection/);
      assert.equal((await db.query('SELECT id FROM products WHERE id=$1', [id])).rows.length, 1);
    } finally { await withFreshConnection(createClient, client => cleanupFixture(client, id)); }
    await assertClean(id);
  });
});
