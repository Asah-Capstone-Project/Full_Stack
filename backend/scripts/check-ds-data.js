import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { parseCsv } from '../src/api/imports.js';
import { DS_HEADERS, FORECAST_PRODUCTS, prepareDsSales } from '../src/api/ds-sales.js';
import { normalizeName } from '../src/api/core.js';

// Pemeriksaan tanpa database. Berkas sumber tidak diubah atau diunggah.
const path = process.argv[2];
if (!path || process.argv.length !== 3)
  throw new Error('Gunakan: npm run data:check -- /path/bananettes_sales_daily_clean.csv');
const rows = parseCsv(await readFile(path)).filter((r) => r.cells.some((c) => c.trim()));
const header = rows.shift()?.cells.map((c) => c.trim()) ?? [];
if (header.length !== DS_HEADERS.length || DS_HEADERS.some((h) => !header.includes(h)))
  throw new Error('Header tidak sesuai CSV bersih DS.');
const products = new Map(
  FORECAST_PRODUCTS.map((name) => [
    normalizeName(name),
    { id: randomUUID(), name, is_active: true },
  ]),
);
const { valid, summary } = prepareDsSales(rows, header, products, 'Asia/Makassar');
console.log(
  JSON.stringify(
    {
      ...summary,
      prepared_rows: valid.length,
      date_from: valid[0]?.sale_date,
      date_to: valid.at(-1)?.sale_date,
    },
    null,
    2,
  ),
);
