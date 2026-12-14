import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPredictionHistory, assessPredictionHistory } from '../src/api/prediction-readiness.js';
import { config, product } from './helpers.js';
import { contractFixture } from '../tools/ae-contract-suite.js';
import { PredictionsService } from '../src/api/predictions.js';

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

test('partial product dates block before run creation or AE; known zero resolves the gap', async () => {
  const payload = contractFixture(false, '2026-12-08');
  const removed = payload.history.pop();
  let report = assessPredictionHistory(payload, 7);
  assert.equal(report.blocking_code, 'INCOMPLETE_HISTORY');
  assert.equal(report.missing_entries_count, 1);
  assert.deepEqual(report.missing_entries[0], { product_id: removed.product_id, product_name: 'Banana Cake', sale_date: removed.sale_date });
  let inserts = 0;
  const db = { async query(sql) {
    if (sql.startsWith('INSERT')) inserts++;
    if (sql.startsWith('SELECT id AS')) return { rows: payload.products };
    if (sql.startsWith('SELECT max')) return { rows: [{ latest_sale_date: '2026-12-08' }] };
    if (sql.includes('sale_date BETWEEN')) return { rows: payload.history };
    return { rows: [] };
  }, async connect() { return { query: db.query, release() {} }; } };
  await assert.rejects(new PredictionsService(db, { ...config, minHistoryDays: 7 }, { post() { assert.fail('AE must not be called'); } }).create(product.id), (e) => e.code === 'INCOMPLETE_HISTORY' && e.meta.missing_entries_count === 1);
  assert.equal(inserts, 0);
  payload.history.push({ ...removed, quantity_sold: 0 });
  report = assessPredictionHistory(payload, 7);
  assert.equal(report.data_ready, true); assert.equal(report.blocking_code, null);
});

test('historical DS remains technically ready while freshness and inferred zero counts are explicit', () => {
  const payload = contractFixture(false, '2026-10-31');
  payload.reference_date = '2026-12-08'; payload.target_date = '2026-12-09';
  payload.latest_sale_date = '2026-10-31'; payload.data_age_days = 38;
  payload.history[0] = { ...payload.history[0], quantity_sold: 0, is_inferred_zero: true };
  const result = assessPredictionHistory(payload, 7);
  assert.equal(result.data_ready, true); assert.equal(result.data_fresh, false); assert.equal(result.operational_ready, false);
  assert.equal(result.products[0].inferred_zero_days, 1); assert.equal(result.products[0].observed_days, 13);
  assert.equal(result.products[0].data_age_days, 38);
  assert.equal(result.note, 'Data penjualan terakhir tercatat 31 Okt 2026, jadi rekomendasi memakai data lama. Tambahkan penjualan terbaru sebelum dipakai untuk keputusan produksi.');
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
