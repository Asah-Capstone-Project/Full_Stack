import { readdir, stat } from 'node:fs/promises';
import pool from '../src/database/pool.js';
import config from '../src/api/config.js';
import { DS_EXPECTED, deleteTeamData, inspectTestData, resetOperationalData } from '../tools/data-uji.js';

// Default hanya membaca. Perubahan wajib --konfirmasi=<nama database> dan backup terbaru.
const MODES = ['--hapus-data-tim', '--reset-operasional'];
const args = process.argv.slice(2);
const mode = args.find((a) => MODES.includes(a));

async function recentBackup() {
  const dir = new URL('../.staging-backups/', import.meta.url);
  let names = [];
  try {
    names = (await readdir(dir)).filter((n) => n.endsWith('.dump'));
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
  }
  const times = await Promise.all(names.map(async (n) => (await stat(new URL(n, dir))).mtimeMs));
  return times.some((t) => Date.now() - t < 2 * 3600000);
}

function print(r) {
  console.log('\nAkun:');
  for (const u of r.users) console.log(`- ${u.full_name} <${u.email}> ${u.is_active ? 'aktif' : 'nonaktif'}`);
  console.log('Produk:');
  for (const p of r.products)
    console.log(`- ${p.name} ${p.id} ${p.fixed_id ? '(ID baku)' : '(ID belum baku)'}${p.is_active ? '' : ' nonaktif'}`);
  const s = r.sales;
  const dsOk = s.ds_rows === DS_EXPECTED.rows && s.inferred_zero === DS_EXPECTED.inferredZero;
  console.log(`Penjualan aktual: ${s.total} baris`);
  console.log(
    `- Unggahan DS: ${s.ds_rows} baris, ${s.inferred_zero} nol asumsi, ${s.ds_from ?? '-'} s.d. ${s.ds_to ?? '-'} ` +
      (dsOk ? '(sesuai 390/181)' : `(TIDAK sesuai harapan ${DS_EXPECTED.rows}/${DS_EXPECTED.inferredZero})`),
  );
  console.log(`- Di luar unggahan DS: ${r.outside.length} baris`);
  for (const o of r.outside.slice(0, 50))
    console.log(`  ${o.sale_date} ${o.product_name} terjual ${o.quantity_sold}, Rp${o.total_amount}, ${o.from_upload ? 'unggahan' : 'manual'} oleh ${o.created_by}`);
  if (r.outside.length > 50) console.log(`  ... ${r.outside.length - 50} baris lain`);
  console.log('Riwayat prediksi:');
  if (!r.predictions.length) console.log('- kosong');
  for (const p of r.predictions)
    console.log(`- ${p.status}${p.error_code ? ` ${p.error_code}` : ''}${p.explanation_source ? `, penjelasan ${p.explanation_source}` : ''}${p.explanation_error_code ? ` ${p.explanation_error_code}` : ''}: ${p.runs} run oleh ${p.requested_by}`);
  const d = r.readiness;
  console.log(
    `Kesiapan prediksi: ${d.data_ready ? 'siap' : `terblokir ${d.blocking_code}`}` +
      `${d.missing_entries_count ? ` (${d.missing_entries_count} pasangan produk/tanggal hilang)` : ''}, ` +
      `window ${d.history_window.start_date} s.d. ${d.history_window.end_date}, ${d.data_fresh ? 'data terbaru' : 'data lama'}`,
  );
}

try {
  if (
    args.some((a) => !/^(--hapus-data-tim|--reset-operasional|--tanpa-backup|--konfirmasi=.+)$/.test(a)) ||
    args.filter((a) => MODES.includes(a)).length > 1
  )
    throw new Error('Opsi: tanpa opsi (cek saja), --hapus-data-tim, atau --reset-operasional, ditambah --konfirmasi=<nama database>.');
  if (!config.databaseUrl) throw new Error('DATABASE_URL belum diisi.');
  const target = new URL(config.databaseUrl);
  const database = decodeURIComponent(target.pathname.slice(1));
  console.log(`Target: ${target.hostname}/${database}`);
  if (mode) {
    if (!args.includes(`--konfirmasi=${database}`))
      throw new Error(`Tambahkan --konfirmasi=${database} untuk mengubah data pada target ini.`);
    if (!args.includes('--tanpa-backup') && !(await recentBackup()))
      throw new Error('Jalankan node tools/backup-staging.js dahulu (backup maksimal 2 jam), atau --tanpa-backup khusus database lokal.');
    if (mode === '--hapus-data-tim') {
      if (!process.env.SEED_TEAM_EMAIL) throw new Error('SEED_TEAM_EMAIL belum diisi.');
      console.log('Dihapus:', await deleteTeamData(pool, process.env.SEED_TEAM_EMAIL));
    } else {
      console.log('Dihapus/diseragamkan:', await resetOperationalData(pool));
      console.log('Lanjutkan dengan impor ulang CSV DS memakai akun PEMILIK, bukan akun tim.');
    }
  }
  print(await inspectTestData(pool, config));
} catch (e) {
  // Pesan saja, tanpa stack yang bisa memuat detail koneksi.
  console.error(`Gagal: ${e.message}`);
  process.exitCode = 1;
} finally {
  await pool.end();
}
