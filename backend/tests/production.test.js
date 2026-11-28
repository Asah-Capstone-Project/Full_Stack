import test from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { DashboardService } from '../src/v12/dashboard.js';
import createApplication from '../src/v12/app.js';
import { config, product, ownerId, inject } from './helpers.js';

test('sales HTTP create/PATCH distinguishes unknown production, known zero and omitted PATCH fields', async () => {
  let saved = null;
  const db = {
    async query(sql, values = []) {
      if (sql.includes('SELECT id,full_name,email')) return { rows: [{ id: ownerId, token_version: 0, is_active: true }] };
      if (sql.startsWith('SELECT id,name,unit_label')) return { rows: [{ ...product, is_active: true }] };
      if (sql.startsWith('INSERT INTO daily_sales') || sql.startsWith('UPDATE daily_sales')) {
        saved = { id: product.id, product_id: values[0], sale_date: values[1], quantity_sold: values[2], total_amount: values[3], quantity_produced: values[4], waste_quantity: values[4] === null ? null : values[4] - values[2] };
        return { rows: [{ id: saved.id }] };
      }
      if (sql.includes('FROM daily_sales')) return { rows: saved ? [{ ...saved }] : [] };
      return { rows: [] };
    },
    async connect() { return { query: db.query, release() {} }; },
  };
  const app = createApplication({ db, config, limits: false });
  const headers = { Authorization: `Bearer ${jwt.sign({ token_version: 0 }, config.jwtSecret, { subject: ownerId })}` };
  const request = (method, path, body) => inject(app, { method, path: `/api/v1${path}`, body, headers });
  const created = await request('POST', '/sales', { product_id: product.id, sale_date: '2026-01-01', quantity_sold: 3, total_amount: '100.05' });
  assert.equal(created.status, 201); assert.equal(created.json.data.quantity_produced, null); assert.equal(created.json.data.waste_quantity, null);
  const path = `/sales/${created.json.data.id}`;
  assert.equal((await request('PATCH', path, { quantity_sold: 4 })).json.data.quantity_produced, null);
  const known = await request('PATCH', path, { quantity_produced: 6 });
  assert.equal(known.status, 200); assert.equal(known.json.data.waste_quantity, 2);
  assert.equal((await request('PATCH', path, { total_amount: '200.00' })).json.data.quantity_produced, 6);
  assert.equal((await request('PATCH', path, { quantity_produced: 0 })).status, 400);
  const cleared = await request('PATCH', path, { quantity_produced: null });
  assert.equal(cleared.status, 200); assert.equal(cleared.json.data.waste_quantity, null);
  assert.equal((await request('PATCH', path, { quantity_sold: 0, quantity_produced: 0 })).json.data.waste_quantity, 0);
});

for (const scenario of [
  { name: 'no records', recorded: 0, known: 0, sumProduced: null, sumWaste: null, produced: null, waste: null, rate: null, completeness: null },
  { name: 'all unknown', recorded: 2, known: 0, sumProduced: null, sumWaste: null, produced: null, waste: null, rate: null, completeness: '0.00' },
  { name: 'partial production', recorded: 2, known: 1, sumProduced: '10', sumWaste: '2', produced: null, waste: null, rate: null, completeness: '50.00' },
  { name: 'recorded zero', recorded: 2, known: 2, sumProduced: '0', sumWaste: '0', produced: 0, waste: 0, rate: null, completeness: '100.00' },
  { name: 'complete production', recorded: 2, known: 2, sumProduced: '20', sumWaste: '4', produced: 20, waste: 4, rate: '20.00', completeness: '100.00' },
]) test(`dashboard production coverage: ${scenario.name}`, async () => {
  const row = {
    product_id: product.id, product_name: product.name, sale_date: '2026-01-01',
    total_revenue: '100.00', total_sold: '16', total_produced: scenario.sumProduced, total_waste: scenario.sumWaste,
    recorded_entries: String(scenario.recorded), production_recorded_entries: String(scenario.known),
  };
  const db = { query: async (sql) => ({ rows: sql.startsWith('SELECT id,name') ? [product] : [row] }) };
  const svc = new DashboardService(db, config);
  const f = { date_from: '2026-01-01', date_to: '2026-01-02' };
  const summary = await svc.summary(f), waste = await svc.waste(f), top = await svc.topProducts(f);
  for (const result of [summary, waste.points[0], top[0]]) {
    assert.equal(result.total_produced, scenario.produced); assert.equal(result.total_waste, scenario.waste);
    assert.equal(result.waste_rate_percent, scenario.rate);
    assert.equal(result.production_recorded_entries, scenario.known);
    assert.equal(result.production_missing_entries, scenario.recorded - scenario.known);
    assert.equal(result.production_completeness_percent, scenario.completeness);
  }
  assert.equal(summary.total_sold, 16); assert.equal(summary.total_revenue, '100.00');
  assert.equal(waste.points[1].total_produced, null); assert.equal(waste.points[1].recorded_entries, 0);
});
