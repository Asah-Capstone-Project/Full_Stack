import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPredictionHistory, assessPredictionHistory } from '../src/api/prediction-readiness.js';
import { config, product } from './helpers.js';

test('history window rolls over at WITA midnight and uses one read-only snapshot', async () => {
  for (const [instant, end, target, start] of [
    ['2026-11-29T15:59:59Z', '2026-11-29', '2026-11-30', '2026-10-05'],
    ['2026-11-29T16:00:00Z', '2026-11-30', '2026-12-01', '2026-10-06'],
  ]) {
    const queries = []; let released = false;
    const db = { connect: async () => ({
      query: async (sql, values) => {
        queries.push({ sql, values });
        return { rows: sql.startsWith('SELECT id AS') ? [{ product_id: product.id, name: product.name, unit_label: 'pcs' }] : [] };
      }, release() { released = true; },
    }) };
    const payload = await loadPredictionHistory(db, config, new Date(instant));
    assert.equal(payload.target_date, target);
    assert.deepEqual(payload.history_window, { start_date: start, end_date: end, missing_dates: 'omitted' });
    assert.equal(queries[0].sql, 'BEGIN');
    assert.match(queries[1].sql, /REPEATABLE READ, READ ONLY/);
    assert.deepEqual(queries.find((q) => q.sql.includes('sale_date BETWEEN')).values, [[product.id], start, end]);
    assert.equal(queries.at(-1).sql, 'COMMIT'); assert.equal(released, true);
  }
});

test('readiness reports no products and rolls back a failed history query', async () => {
  const payload = { products: [], history: [] };
  assert.equal(assessPredictionHistory(payload, 14).data_ready, false);
  assert.equal(assessPredictionHistory(payload, 14).blocking_code, 'NO_ACTIVE_PRODUCTS');
  const queries = []; let released = false;
  const db = { connect: async () => ({ query: async (sql) => {
    queries.push(sql); if (sql.startsWith('SELECT')) throw new Error('test failure'); return { rows: [] };
  }, release() { released = true; } }) };
  await assert.rejects(loadPredictionHistory(db, config), /test failure/);
  assert.equal(queries.at(-1), 'ROLLBACK'); assert.equal(released, true);
});
