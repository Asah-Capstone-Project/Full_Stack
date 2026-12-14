import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { DS_HEADERS, FORECAST_PRODUCTS, prepareDsSales } from '../src/api/ds-sales.js';
import { normalizeName } from '../src/api/core.js';
import { ImportsService, parseCsv } from '../src/api/imports.js';
import { loadPredictionHistory, assessPredictionHistory } from '../src/api/prediction-readiness.js';
import { config } from './helpers.js';
import { DashboardService } from '../src/api/dashboard.js';

const products = FORECAST_PRODUCTS.map((name) => ({
  id: randomUUID(),
  name,
  is_active: true,
  unit_label: 'pcs',
}));
const productMap = new Map(products.map((p) => [normalizeName(p.name), p]));
const csv = (lines) => Buffer.from([DS_HEADERS.join(','), ...lines].join('\n'));
const prepare = (lines) => {
  const rows = parseCsv(csv(lines));
  return prepareDsSales(rows.slice(1), rows[0].cells, productMap, config.timezone);
};

test('DS variants aggregate money exactly and exclusions follow AE baseline', () => {
  const { valid, summary } = prepare([
    '2026-06-01,Banana Strudel Choco Cheese,Reguler,2,140000.10',
    '2026-06-01,Banana Strudel Choco Half,Reguler,1,35000.25',
    '2026-06-01,Banana Nugget Vanilla,Reguler,3,105000',
    '2026-06-01,Banana Cake Pcs,Reguler,50,175000',
    '2026-06-01,Banana Pudding Original,Reguler,1,25000',
    '2026-06-02,October Duo,Promo/Hampers,2,120000',
  ]);
  assert.equal(valid.length, 6);
  assert.deepEqual(
    valid.map((s) => s.quantity_sold),
    [3, 3, 0, 0, 0, 0],
  );
  assert.equal(valid[0].total_amount, '175000.35');
  assert.equal(summary.included_amount, '280000.35');
  assert.equal(summary.excluded_amount, '320000.00');
  assert.equal(summary.included_source_rows, 3);
  assert.equal(summary.excluded_source_rows, 3);
  assert.equal(summary.inferred_zero_rows, 4);
  assert(valid.every((s) => s.quantity_produced === null));
  assert.equal(valid[0].is_inferred_zero, false);
  assert.equal(valid[2].is_inferred_zero, true);
});

test('DS duplicate, malformed date, category, negative values and aggregate overflow are rejected', () => {
  const line = '2026-06-01,Banana Strudel Choco,Reguler,2,100';
  for (const lines of [
    [line, line],
    ['2026-13-01,Banana Strudel Choco,Reguler,2,100'],
    ['2026-06-01,Banana Strudel Choco,Typo,2,100'],
    ['2026-06-01,Banana Strudel Choco,Reguler,-1,100'],
    ['2026-06-01,Banana Strudel Choco,Reguler,2,-100'],
    ['2026-06-01,Banana Strudel Choco,Reguler,2147483647,100', line.replace('Choco,', 'Cheese,')],
    [
      '2026-06-01,Banana Strudel Choco,Reguler,1,999999999999.99',
      line.replace('Choco,', 'Cheese,'),
    ],
  ]) {
    assert.throws(
      () => prepare(lines),
      (error) => error.code === 'IMPORT_VALIDATION_FAILED' && error.details.length > 0,
    );
  }
});

test('DS import keeps atomic insertion, inferred-zero marker and batch ID without a log table', async () => {
  const queries = [];
  let inserted;
  const db = {
    query: async (sql, values) => {
      queries.push(sql);
      assert(!sql.includes('sales_imports'));
      if (sql.startsWith('SELECT id,name')) return { rows: products };
      if (sql.startsWith('INSERT INTO daily_sales')) inserted = values;
      return { rows: [] };
    },
    connect: async () => ({ query: db.query, release() {} }),
  };
  const result = await new ImportsService(db, config).upload(
    {
      originalname: 'ds.csv',
      buffer: csv([
        '2026-06-01,Banana Strudel Choco,Reguler,2,100',
        '2026-06-01,Banana Cake Choco,Reguler,1,50',
      ]),
    },
    randomUUID(),
  );
  assert.equal(result.inserted_rows, 3);
  assert.equal(result.source_rows, 2);
  assert.equal(result.inferred_zero_rows, 1);
  assert.deepEqual(inserted[4], [null, null, null]);
  assert.deepEqual(inserted[7], [false, true, false]);
  assert.equal(inserted[6], result.import_id);
  assert.equal(queries.at(-1), 'COMMIT');
});

test('historical DS remains usable without moving its dates; age is disclosed', async () => {
  const db = {
    connect: async () => ({
      query: async (sql, values) => {
        if (sql.startsWith('SELECT id AS'))
          return {
            rows: products.map((p) => ({
              product_id: p.id,
              name: p.name,
              unit_label: p.unit_label,
            })),
          };
        if (sql.startsWith('SELECT max')) return { rows: [{ latest_sale_date: '2026-10-31' }] };
        if (sql.includes('sale_date BETWEEN')) {
          assert.deepEqual(values.slice(1), ['2026-09-06', '2026-10-31']);
          return {
            rows: products.flatMap((p) =>
              Array.from({ length: 7 }, (_, i) => ({
                product_id: p.id,
                sale_date: `2026-10-${25 + i}`,
                quantity_sold: 0,
                quantity_produced: null,
                waste_quantity: null,
                total_amount: '0.00',
              })),
            ),
          };
        }
        return { rows: [] };
      },
      release() {},
    }),
  };
  const payload = await loadPredictionHistory(db, config, new Date('2026-12-02T10:00:00Z'));
  assert.equal(payload.target_date, '2026-12-03');
  assert.equal(payload.history_window.end_date, '2026-10-31');
  const readiness = assessPredictionHistory(payload, 7);
  assert.equal(readiness.data_ready, true);
  assert.equal(readiness.data_age_days, 32);
  assert.match(readiness.note, /31 Okt 2026/);
});

test('bundled DS findings resolve real product IDs and respect product/date filters', async () => {
  const svc = new DashboardService(
    { query: async () => ({ rows: products }) },
    { ...config, insightsFile: null },
  );
  const filter = { date_from: '2026-06-01', date_to: '2026-10-31' };
  const result = await svc.insights(filter);
  assert.equal(result.items.length, 4);
  const strudel = result.items.find((i) => i.id === 'ds-strudel-2026');
  assert.deepEqual(strudel.product_ids, [products[0].id]);
  assert.match(strudel.description, /862/);
  const selected = await svc.insights({ ...filter, product_id: products[1].id });
  assert.deepEqual(
    selected.items.map((i) => i.id),
    ['ds-nugget-2026', 'ds-production-2026'],
  );
  const october = await svc.insights({ date_from: '2026-10-01', date_to: '2026-10-31' });
  assert.equal(october.items.length, 4);
  assert.equal(october.note, null);
  // Periode tanpa temuan tetap menampilkan temuan terbaru beserta periodenya sendiri.
  const december = await svc.insights({ date_from: '2026-12-01', date_to: '2026-12-02' });
  assert.equal(december.items.length, 4);
  assert.match(december.note, /2026-06-01 s\.d\. 2026-10-31/);
  assert.ok(december.items.every((i) => i.period_start === '2026-06-01' && i.period_end === '2026-10-31'));
  assert.deepEqual(
    (await svc.insights({ date_from: '2026-12-01', date_to: '2026-12-02', product_id: products[2].id })).items.map((i) => i.id),
    ['ds-cake-2026', 'ds-production-2026'],
  );
});

test('DS names match product families without case sensitivity', () => {
  const { valid, summary } = prepare([
    '2026-06-03,banana strudel choco,Reguler,2,120000',
    '2026-06-03,BANANA NUGGET,Reguler,1,30000',
    '2026-06-03,banana cake pcs,Reguler,40,140000',
  ]);
  assert.deepEqual(valid.map((s) => s.quantity_sold), [2, 1, 0]);
  assert.equal(summary.excluded_source_rows, 1);
});
