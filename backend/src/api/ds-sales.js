import { ApiError, decimal, normalizeName, validDate, today } from './core.js';

// Mengikuti petakan_produk() dan siapkan_panel() pada baseline.py milik AE.
export const DS_HEADERS = [
  'tanggal_transaksi',
  'nama_produk',
  'kategori_order',
  'jumlah_terjual',
  'total_harga',
];
export const FORECAST_PRODUCTS = ['Banana Strudel', 'Banana Nugget', 'Banana Cake'];
export const DS_MAPPING_VERSION = 'ae-baseline-mean7-v0';

function productFamily(name, category) {
  if (category !== 'Reguler') return null;
  const key = normalizeName(name);
  if (key === normalizeName('Banana Cake Pcs')) return null;
  return FORECAST_PRODUCTS.find((family) => key.startsWith(normalizeName(family))) ?? null;
}

function cents(value) {
  return BigInt(value.replace('.', ''));
}

function money(value) {
  return `${value / 100n}.${String(value % 100n).padStart(2, '0')}`;
}

export function prepareDsSales(rows, header, products, timezone) {
  const errors = [];
  const dates = new Set();
  const seen = new Set();
  const grouped = new Map();
  const excluded = new Map();
  let includedRows = 0;
  let includedAmount = 0n;
  let excludedAmount = 0n;
  let includedQuantity = 0;
  let excludedQuantity = 0;

  for (const row of rows) {
    const raw = Object.fromEntries(header.map((key, i) => [key, row.cells[i]?.trim() ?? '']));
    const fail = (column, code) => errors.push({ row: row.row, column, code });
    const before = errors.length;
    if (row.cells.length !== header.length) fail('file', 'INVALID_FORMAT');
    if (!validDate(raw.tanggal_transaksi)) fail('tanggal_transaksi', 'INVALID_DATE');
    else if (raw.tanggal_transaksi > today(timezone))
      fail('tanggal_transaksi', 'FUTURE_DATE_NOT_ALLOWED');
    if (!raw.nama_produk) fail('nama_produk', 'REQUIRED');
    if (!['Reguler', 'Promo/Hampers'].includes(raw.kategori_order))
      fail('kategori_order', 'INVALID_FORMAT');
    const quantity = Number(raw.jumlah_terjual);
    if (
      !/^\d+$/.test(raw.jumlah_terjual) ||
      !Number.isSafeInteger(quantity) ||
      quantity > 2147483647
    )
      fail('jumlah_terjual', 'OUT_OF_RANGE');
    const amount = decimal(raw.total_harga);
    if (amount === null) fail('total_harga', 'INVALID_DECIMAL');
    const sourceKey = `${raw.tanggal_transaksi}:${normalizeName(raw.nama_produk)}:${raw.kategori_order}`;
    if (seen.has(sourceKey)) fail('tanggal_transaksi,nama_produk', 'DUPLICATE_IN_FILE');
    seen.add(sourceKey);
    if (errors.length !== before) continue;

    dates.add(raw.tanggal_transaksi);
    const family = productFamily(raw.nama_produk, raw.kategori_order);
    if (!family) {
      const entry = excluded.get(raw.nama_produk) ?? {
        product_name: raw.nama_produk,
        rows: 0,
        quantity_sold: 0,
      };
      entry.rows++;
      entry.quantity_sold += quantity;
      excluded.set(raw.nama_produk, entry);
      excludedAmount += cents(amount);
      excludedQuantity += quantity;
      continue;
    }

    const product = products.get(normalizeName(family));
    if (!product || !product.is_active) {
      fail('nama_produk', product ? 'INACTIVE_PRODUCT' : 'UNKNOWN_PRODUCT');
      continue;
    }
    const key = `${raw.tanggal_transaksi}:${product.id}`;
    const entry = grouped.get(key) ?? {
      product_id: product.id,
      sale_date: raw.tanggal_transaksi,
      quantity_sold: 0,
      total_cents: 0n,
      quantity_produced: null,
      is_inferred_zero: false,
      row: row.row,
    };
    entry.quantity_sold += quantity;
    entry.total_cents += cents(amount);
    if (entry.quantity_sold > 2147483647) fail('jumlah_terjual', 'OUT_OF_RANGE');
    if (entry.total_cents > 99999999999999n) fail('total_harga', 'OUT_OF_RANGE');
    grouped.set(key, entry);
    includedRows++;
    includedAmount += cents(amount);
    includedQuantity += quantity;
  }

  if (errors.length) throw new ApiError('IMPORT_VALIDATION_FAILED', 400, errors);
  if (!includedRows)
    throw new ApiError('IMPORT_VALIDATION_FAILED', 400, [
      { row: 1, column: 'nama_produk', code: 'UNKNOWN_PRODUCT' },
    ]);

  // Hanya format dataset lengkap DS memakai asumsi nol pada hari buka milik AE.
  // Form dan template biasa tidak mengisi tanggal/produk yang tidak dicatat.
  const valid = [];
  let inferredZeroRows = 0;
  for (const date of [...dates].sort()) {
    for (const family of FORECAST_PRODUCTS) {
      const product = products.get(normalizeName(family));
      if (!product || !product.is_active)
        throw new ApiError('IMPORT_VALIDATION_FAILED', 400, [
          { row: 1, column: 'nama_produk', code: product ? 'INACTIVE_PRODUCT' : 'UNKNOWN_PRODUCT' },
        ]);
      const entry = grouped.get(`${date}:${product.id}`);
      if (entry) {
        const { total_cents, ...sale } = entry;
        valid.push({ ...sale, total_amount: money(total_cents) });
      } else {
        inferredZeroRows++;
        valid.push({
          product_id: product.id,
          sale_date: date,
          quantity_sold: 0,
          total_amount: '0.00',
          quantity_produced: null,
          is_inferred_zero: true,
          row: 1,
        });
      }
    }
  }
  return {
    valid,
    summary: {
      format: 'ds',
      mapping_version: DS_MAPPING_VERSION,
      source_rows: rows.length,
      included_source_rows: includedRows,
      excluded_source_rows: rows.length - includedRows,
      inferred_zero_rows: inferredZeroRows,
      recorded_days: dates.size,
      included_quantity: includedQuantity,
      excluded_quantity: excludedQuantity,
      included_amount: money(includedAmount),
      excluded_amount: money(excludedAmount),
      excluded_products: [...excluded.values()],
      note: 'Cakupan SPK: Strudel, Nugget, Cake reguler sesuai baseline AE. Nol hasil asumsi hari buka ditandai; produksi tetap tidak diketahui. Jumlah unit mengikuti dataset AE, tanpa konversi half/box.',
    },
  };
}
