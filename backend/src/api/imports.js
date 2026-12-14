import { extname, basename } from 'node:path';
import { ApiError, normalizeName, transaction, uuid } from './core.js';
import { workbookRows, makeWorkbook } from './xlsx.js';
import { validateSale } from './validation.js';
import { DS_HEADERS, prepareDsSales } from './ds-sales.js';

// Format lama dengan jumlah_produksi; tetap diterima saat impor.
export const HEADERS = [
  'tanggal_transaksi',
  'nama_produk',
  'jumlah_terjual',
  'total_harga',
  'jumlah_produksi',
];
const columnFor = {
  sale_date: HEADERS[0],
  product_id: HEADERS[1],
  quantity_sold: HEADERS[2],
  total_amount: HEADERS[3],
  quantity_produced: HEADERS[4],
};

// CSV quotes, escaped quotes and multiline fields; row always means the physical starting line.
export function parseCsv(buffer) {
  let text;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(buffer).replace(/^\uFEFF/, '');
  } catch {
    throw new ApiError('UNSUPPORTED_FILE_TYPE', 415);
  }
  if (text.includes('\0')) throw new ApiError('UNSUPPORTED_FILE_TYPE', 415);
  const header = text.split(/\r?\n/, 1)[0];
  const separator = header.includes(';') ? ';' : ',';
  const rows = [];
  let cells = [],
    cell = '',
    quoted = false,
    closed = false,
    line = 1,
    start = 1;
  const finishCell = () => {
    cells.push(cell);
    cell = '';
    closed = false;
  };
  const finishRow = () => {
    finishCell();
    rows.push({ row: start, cells });
    cells = [];
    start = line + 1;
  };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          quoted = false;
          closed = true;
        }
      } else {
        cell += ch;
        if (ch === '\n') line++;
      }
    } else if (ch === '"' && !cell && !closed) quoted = true;
    else if (ch === separator) finishCell();
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      finishRow();
      line++;
    } else if (closed || ch === '"')
      throw new ApiError('IMPORT_VALIDATION_FAILED', 400, [
        { row: line, column: 'file', code: 'INVALID_FORMAT' },
      ]);
    else cell += ch;
  }
  if (quoted)
    throw new ApiError('IMPORT_VALIDATION_FAILED', 400, [
      { row: start, column: 'file', code: 'INVALID_FORMAT' },
    ]);
  if (cell || cells.length || closed) finishRow();
  return rows;
}

export async function makeTemplate(format, products) {
  if (format === 'csv') return Buffer.from(`${DS_HEADERS.join(',')}\n`);
  const names = products.map((p) => p.name);
  return makeWorkbook([
    {
      name: 'Penjualan',
      freezeHeader: true,
      columns: [
        { width: 18, style: 'date' },
        { width: 34, style: 'text' },
        { width: 18, style: 'text' },
        { width: 16, style: 'integer' },
        { width: 16, style: 'money' },
      ],
      rows: [DS_HEADERS.map((v) => ({ v, s: 'header' }))],
      validations: [
        // Daftar nama hanya saran; nama varian tetap boleh diketik.
        { range: 'B2:B10001', list: names, strict: false },
        {
          range: 'C2:C10001',
          list: ['Reguler', 'Promo/Hampers'],
          strict: true,
          errorTitle: 'Kategori tidak dikenal',
          error: 'Pilih Reguler atau Promo/Hampers.',
        },
      ],
    },
    {
      name: 'Petunjuk',
      columns: [{ width: 20 }, { width: 62 }, { width: 16 }, { width: 16 }, { width: 14 }],
      rows: [
        [
          { v: 'Kolom', s: 'header' },
          { v: 'Cara mengisi', s: 'header' },
        ],
        [
          { v: 'tanggal_transaksi', s: 'wrap' },
          {
            v: 'Tanggal penjualan, format YYYY-MM-DD. Tidak boleh tanggal yang akan datang.',
            s: 'wrap',
          },
        ],
        [
          { v: 'nama_produk', s: 'wrap' },
          {
            v: `${names.join(', ')}, atau nama variannya, misalnya Banana Strudel Choco Cheese. Varian pada tanggal yang sama dijumlahkan.`,
            s: 'wrap',
          },
        ],
        [
          { v: 'kategori_order', s: 'wrap' },
          {
            v: 'Reguler atau Promo/Hampers. Hanya Reguler yang dihitung untuk prediksi.',
            s: 'wrap',
          },
        ],
        [
          { v: 'jumlah_terjual', s: 'wrap' },
          { v: 'Jumlah terjual dalam pcs, bilangan bulat 0 atau lebih.', s: 'wrap' },
        ],
        [
          { v: 'total_harga', s: 'wrap' },
          { v: 'Total rupiah untuk baris tersebut, tanpa titik ribuan.', s: 'wrap' },
        ],
        [],
        [{ v: 'Catatan', s: 'bold' }],
        ['Satu baris untuk satu nama produk, kategori, dan tanggal. Rumus tidak diterima.'],
        [
          'Produk yang tidak ditulis pada tanggal yang ada di file dianggap tidak terjual pada tanggal itu.',
        ],
        [
          'Jumlah produksi tidak diisi di sini. Isi lewat formulir atau menu ubah data setelah unggah.',
        ],
        ['Hanya sheet Penjualan yang dibaca saat unggah.'],
        [],
        [{ v: 'Contoh pengisian', s: 'bold' }],
        DS_HEADERS.map((v) => ({ v, s: 'header' })),
        ['2026-12-01', 'Banana Strudel Choco Cheese', 'Reguler', '3', '210000'],
        ['2026-12-01', 'Banana Nugget', 'Reguler', '2', '60000'],
        ['2026-12-01', 'Ayu Hampers', 'Promo/Hampers', '1', '145000'],
      ],
    },
  ]);
}

export class ImportsService {
  constructor(db, config) {
    this.db = db;
    this.config = config;
  }
  async upload(file, userId) {
    if (!file)
      throw new ApiError('IMPORT_VALIDATION_FAILED', 400, [
        { row: 1, column: 'file', code: 'REQUIRED' },
      ]);
    const name = basename(file.originalname).slice(0, 255);
    const importId = uuid();
    try {
      if (file.buffer.length > this.config.uploadMaxBytes)
        throw new ApiError('FILE_TOO_LARGE', 413);
      const ext = extname(name).toLowerCase();
      if (
        !['.csv', '.xlsx'].includes(ext) ||
        (ext === '.xlsx' && (file.buffer.length < 2 || file.buffer.readUInt16LE(0) !== 0x4b50))
      )
        throw new ApiError('UNSUPPORTED_FILE_TYPE', 415);
      const parsed =
        ext === '.csv'
          ? parseCsv(file.buffer)
          : await workbookRows(file.buffer, this.config.uploadMaxRows);
      const rows = parsed.filter((r) => r.cells.some((c) => c.trim() !== ''));
      if (!rows.length) throw new ApiError('IMPORT_EMPTY_FILE', 400);
      const header = rows.shift().cells.map((c) => c.trim());
      const total = rows.length;
      if (total > this.config.uploadMaxRows) throw new ApiError('IMPORT_TOO_MANY_ROWS', 400);
      const errors = [];
      const isDs = header.includes('kategori_order');
      const expected = isDs ? DS_HEADERS : HEADERS;
      for (const h of expected)
        if (!header.includes(h)) errors.push({ row: 1, column: h, code: 'MISSING_COLUMN' });
      for (const h of header)
        if (!expected.includes(h) || header.indexOf(h) !== header.lastIndexOf(h))
          errors.push({ row: 1, column: h, code: 'UNEXPECTED_COLUMN' });
      if (errors.length) throw new ApiError('IMPORT_VALIDATION_FAILED', 400, errors);
      if (!total) throw new ApiError('IMPORT_EMPTY_FILE', 400);
      const products = new Map(
        (await this.db.query('SELECT id,name,is_active FROM products')).rows.map((p) => [
          normalizeName(p.name),
          p,
        ]),
      );
      const prepared = isDs
        ? prepareDsSales(rows, header, products, this.config.timezone)
        : { valid: [], summary: { format: 'template', source_rows: total, inferred_zero_rows: 0 } };
      const seen = new Map();
      const valid = prepared.valid;
      for (const row of isDs ? [] : rows) {
        // XLSX omits trailing empty cells. Restore their positions from the header;
        // required missing values still fail validation. CSV must retain delimiters.
        if (ext === '.xlsx' && row.cells.length < header.length)
          row.cells = Array.from({ length: header.length }, (_, i) => row.cells[i] ?? '');
        if (row.cells.length !== header.length) {
          errors.push({ row: row.row, column: 'file', code: 'INVALID_FORMAT' });
          continue;
        }
        const raw = Object.fromEntries(header.map((h, i) => [h, row.cells[i].trim()]));
        const product = products.get(normalizeName(raw.nama_produk));
        if (!product) {
          errors.push({ row: row.row, column: 'nama_produk', code: 'UNKNOWN_PRODUCT' });
          continue;
        }
        if (!product.is_active) {
          errors.push({ row: row.row, column: 'nama_produk', code: 'INACTIVE_PRODUCT' });
          continue;
        }
        const integer = (v) => (/^-?\d+$/.test(v) ? Number(v) : v);
        try {
          const value = validateSale(
            {
              product_id: product.id,
              sale_date: raw.tanggal_transaksi,
              quantity_sold: integer(raw.jumlah_terjual),
              total_amount: raw.total_harga,
              quantity_produced: raw.jumlah_produksi === '' ? null : integer(raw.jumlah_produksi),
            },
            this.config.timezone,
          );
          const key = `${value.product_id}:${value.sale_date}`;
          if (seen.has(key))
            errors.push({
              row: row.row,
              column: 'tanggal_transaksi,nama_produk',
              code: 'DUPLICATE_IN_FILE',
              first_row: seen.get(key),
            });
          seen.set(key, row.row);
          valid.push({ ...value, is_inferred_zero: false, row: row.row });
        } catch (e) {
          if (!(e instanceof ApiError)) throw e;
          errors.push(
            ...e.details.map((d) => ({
              row: row.row,
              column: columnFor[d.field] || d.field,
              code: d.code,
            })),
          );
        }
      }
      if (valid.length > this.config.uploadMaxRows) throw new ApiError('IMPORT_TOO_MANY_ROWS', 400);
      await transaction(this.db, async (c) => {
        // Serialize import writers, then still rely on UNIQUE for concurrent manual writes.
        await c.query('LOCK TABLE daily_sales IN SHARE ROW EXCLUSIVE MODE');
        if (valid.length) {
          const existing = (
            await c.query(
              'SELECT id,product_id,sale_date FROM daily_sales WHERE (product_id,sale_date) IN (SELECT * FROM unnest($1::uuid[],$2::date[]))',
              [valid.map((v) => v.product_id), valid.map((v) => v.sale_date)],
            )
          ).rows;
          const keys = new Map(existing.map((r) => [`${r.product_id}:${r.sale_date}`, r.id]));
          for (const v of valid)
            if (keys.has(`${v.product_id}:${v.sale_date}`))
              errors.push({
                row: v.row,
                column: 'tanggal_transaksi,nama_produk',
                code: 'DUPLICATE_SALE',
                existing_id: keys.get(`${v.product_id}:${v.sale_date}`),
              });
        }
        if (errors.length)
          throw new ApiError(
            'IMPORT_VALIDATION_FAILED',
            400,
            errors.sort((a, b) => a.row - b.row),
          );
        await c.query(
          `INSERT INTO daily_sales(product_id,sale_date,quantity_sold,total_amount,quantity_produced,created_by,import_id,is_inferred_zero)
          SELECT p,d,s,a,q,$6,$7,z FROM unnest($1::uuid[],$2::date[],$3::int[],$4::numeric[],$5::int[],$8::boolean[]) AS t(p,d,s,a,q,z)`,
          [
            valid.map((v) => v.product_id),
            valid.map((v) => v.sale_date),
            valid.map((v) => v.quantity_sold),
            valid.map((v) => v.total_amount),
            valid.map((v) => v.quantity_produced),
            userId,
            importId,
            valid.map((v) => v.is_inferred_zero),
          ],
        );
      });
      const dates = valid.map((v) => v.sale_date).sort();
      return {
        import_id: importId,
        file_name: name,
        status: 'succeeded',
        total_rows: total,
        inserted_rows: valid.length,
        date_from: dates[0],
        date_to: dates.at(-1),
        ...prepared.summary,
      };
    } catch (e) {
      const error = e instanceof ApiError ? e : new ApiError('INTERNAL_ERROR', 500);
      error.meta = { ...error.meta, import_id: importId };
      throw error;
    }
  }
}
