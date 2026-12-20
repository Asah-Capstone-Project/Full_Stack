import pg from 'pg';
import pool from '../src/database/pool.js';
import config, { parseTenantDatabases } from '../src/api/config.js';
import { keepDsOnly, replaceWithDummy } from '../tools/data-uji.js';

// Menyiapkan database akun terpisah: salinan DS (default) atau data dummy. Database utama selalu ditolak.
const args = process.argv.slice(2);
const email = args.find((a) => a.startsWith('--akun='))?.slice(7).trim().toLowerCase();
const data = args.find((a) => a.startsWith('--data='))?.slice(7) ?? 'ds';
let tenant;
try {
  if (!email || !['ds', 'dummy'].includes(data) || args.some((a) => !/^(--akun=.+|--data=.+|--konfirmasi=.+)$/.test(a)))
    throw new Error('Opsi: --akun=<email> --konfirmasi=<nama database akun> [--data=ds|dummy].');
  const url = parseTenantDatabases(config.tenantDatabases, config.databaseUrl).get(email);
  if (!url) throw new Error('Email tersebut tidak ada di TENANT_DATABASES.');
  const database = decodeURIComponent(new URL(url).pathname.slice(1));
  if (!args.includes(`--konfirmasi=${database}`))
    throw new Error(`Tambahkan --konfirmasi=${database} untuk mengubah database akun ini.`);
  const main = (await pool.query('SELECT id FROM users WHERE lower(btrim(email))=$1', [email])).rows[0];
  if (!main) throw new Error('Akun belum ada di database utama.');
  tenant = new pg.Pool({ connectionString: url, connectionTimeoutMillis: 15000, max: 1 });
  // Penjualan dan prediksi merujuk users(id), jadi akun harus ikut tersalin saat branch dibuat.
  const copy = (await tenant.query('SELECT id FROM users WHERE id=$1', [main.id])).rows[0];
  if (!copy) throw new Error('Akun tidak ada di database ini. Buat ulang branch SETELAH akun dibuat.');
  console.log(data === 'dummy' ? await replaceWithDummy(tenant, main.id, config.timezone) : await keepDsOnly(tenant));
} catch (e) {
  console.error(`Gagal: ${e.message}`);
  process.exitCode = 1;
} finally {
  await Promise.all([pool.end(), tenant?.end()]);
}
