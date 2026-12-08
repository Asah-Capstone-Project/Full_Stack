import test from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { loadAssistantContext, boundAssistantContext } from '../src/api/assistant-context.js';
import { validateAssistantAnswer } from '../src/api/ai-contract.js';
import createApplication from '../src/api/app.js';
import { config, product, ownerId, inject } from './helpers.js';

const run = {
  id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', target_date: '2026-11-01', history_end_date: '2026-10-31',
  model_version: 'lightgbm-v1', recommendation_rule_version: 'rule-round-v1',
  products_snapshot: [{ product_id: product.id, unit_label: 'box' }],
};
function contextDb({ latest = '2026-10-31', prediction = run, fail = false } = {}) {
  const queries = [];
  let released = false;
  const db = { async query(sql, values) {
    queries.push({ sql, values });
    if (sql.includes('SELECT id,full_name,email')) return { rows: [{ id: ownerId, token_version: 0, is_active: true }] };
    if (sql.startsWith('SELECT max(sale_date)')) {
      assert.match(sql, /data_origin='actual'/); assert.match(sql, /sale_date <= \$1/);
      if (fail) throw new Error('test database failure');
      return { rows: [{ latest_sale_date: latest }] };
    }
    if (sql.includes('FROM prediction_runs')) {
      assert.match(sql, /status='succeeded'/);
      return { rows: prediction ? [prediction] : [] };
    }
    if (sql.includes('FROM prediction_items')) return { rows: [{ product_id: product.id, product_name: product.name, predicted_demand: '3.200', recommended_quantity: 3 }] };
    if (sql.includes('COALESCE(sum(total_amount)')) return { rows: [{ total_revenue: '100.05', total_sold: '3', total_produced: null, total_waste: null, recorded_entries: '2', production_recorded_entries: '0', inferred_zero_entries: '1' }] };
    if (sql.startsWith('SELECT id,name')) return { rows: [product] };
    if (sql.includes('SELECT p.name AS product_name')) return { rows: [{ product_name: product.name, unit_label: 'box', total_sold: '3', total_revenue: '100.05' }] };
    assert(['BEGIN', 'SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY', 'COMMIT', 'ROLLBACK'].includes(sql), sql);
    return { rows: [] };
  }, async connect() { return { query: db.query, release() { released = true; } }; } };
  return { db, queries, isReleased: () => released };
}

test('assistant context uses one read-only snapshot, real periods, nullable production and snapshot units', async () => {
  const { db, queries, isReleased } = contextDb();
  const context = await loadAssistantContext(db, config, undefined, new Date('2026-12-08T00:00:00Z'));
  assert.deepEqual(context.sales_summary.period, { from: '2026-10-02', to: '2026-10-31' });
  assert.equal(context.sales_summary.total_revenue, '100.05');
  assert.equal(context.sales_summary.total_waste, null);
  assert.equal(context.sales_summary.total_produced, null);
  assert.equal(context.sales_summary.inferred_zero_entries, 1);
  assert.equal(context.sales_summary.observed_entries, 1);
  assert.equal(context.sales_summary.data_age_days, 38);
  assert.equal(context.latest_prediction.is_for_tomorrow, false);
  assert.equal(context.latest_prediction.items[0].unit_label, 'box');
  assert.equal(context.latest_prediction.items[0].recommended_quantity, 3);
  assert.equal(context.latest_prediction.items[0].predicted_demand, '3.200');
  assert.equal(queries[0].sql, 'BEGIN'); assert.match(queries[1].sql, /READ ONLY/);
  assert.equal(queries.at(-1).sql, 'COMMIT'); assert.equal(isReleased(), true);
  assert(!queries.some(({ sql }) => /^(INSERT|UPDATE|DELETE)/.test(sql)));
  assert(!JSON.stringify(context).includes(ownerId));
});

test('missing relevant data stays empty for AE guards; no raw errors or invented context', async () => {
  for (const [state, intent] of [[{ latest: null, prediction: null }, undefined], [{ prediction: null }, 'prediction'], [{ latest: null }, 'sales']]) {
    const { db } = contextDb(state);
    assert.deepEqual(await loadAssistantContext(db, config, intent), {});
  }
  const guide = contextDb();
  assert.deepEqual(await loadAssistantContext(guide.db, config, 'system_guide'), {});
  assert.equal(guide.queries.length, 0);
  const failed = contextDb({ fail: true });
  await assert.rejects(loadAssistantContext(failed.db, config), /test database failure/);
  assert.equal(failed.queries.at(-1).sql, 'ROLLBACK'); assert.equal(failed.isReleased(), true);
});

test('assistant context fits AE budget without cutting strings, changing totals or losing period', () => {
  const context = { sales_summary: { period: { from: '2026-10-01', to: '2026-10-31' }, total_revenue: '123456.78', products: Array.from({ length: 40 }, () => ({ product_name: 'Produk '.repeat(16), total_sold: 100 })) } };
  const bounded = boundAssistantContext(context);
  assert(JSON.stringify(bounded, null, 1).length <= 3500);
  assert(bounded.omitted_product_entries > 0);
  assert.equal(bounded.sales_summary.total_revenue, '123456.78');
  assert.equal(bounded.sales_summary.period.to, '2026-10-31');
});

test('authenticated chat sends database context, rejects client context, validates navigation', async () => {
  const { db } = contextDb();
  let sent, options;
  const answer = { answer: 'Penjualan tersedia untuk periode data terakhir.', intent: 'sales', sources: [{ title: 'Ringkasan penjualan', type: 'penjualan' }], navigation: { route: '/dashboard', label: 'Dashboard', unexpected: 'discard' } };
  const app = createApplication({ db, config, limits: false, ai: { async post(path, body, opts) {
    assert.equal(path, '/v1/assistant/chat'); sent = body; options = opts; return answer;
  } } });
  const headers = { Authorization: `Bearer ${jwt.sign({ token_version: 0 }, config.jwtSecret, { subject: ownerId })}` };
  const response = await inject(app, { method: 'POST', path: '/api/v1/assistant/chat', headers, body: { message: 'Berapa penjualan?', intent: 'sales' } });
  assert.equal(response.status, 200); assert.equal(sent.context.sales_summary.total_revenue, '100.05');
  assert.equal(options.chat, true); assert(options.requestId); assert(options.deadline > Date.now());
  assert.deepEqual(response.json.data.navigation, { route: '/dashboard', label: 'Dashboard' });
  const forged = await inject(app, { method: 'POST', path: '/api/v1/assistant/chat', headers, body: { message: 'Berapa penjualan?', context: { total_revenue: '999999' } } });
  assert.equal(forged.status, 400);
  const missing = validateAssistantAnswer({ ...answer, intent: 'prediction', answer: 'Buat 999 produk besok.' }, { latest_prediction: null, sales_summary: { total_sold: 3 } });
  assert.match(missing.answer, /belum tersedia/); assert.deepEqual(missing.sources, []);
  assert(!missing.answer.includes('999'));
  for (const bad of [null, { ...answer, answer: ' ' }, { ...answer, navigation: { route: 'https://example.test', label: 'Buka' } }, { ...answer, sources: [{ title: 'x'.repeat(301), type: 'panduan' }] }])
    assert.throws(() => validateAssistantAnswer(bad), (error) => error.code === 'AI_BAD_RESPONSE');
});
