import bcrypt from 'bcrypt';
import pool from '../src/database/pool.js';
import config, { parseTenantDatabases } from '../src/api/config.js';
import { transaction } from '../src/api/core.js';
import { insertNewAccount, readExtraAccount } from '../tools/akun.js';

// Membuat akun asesor/publik (nonaktif) atau mengaktifkannya. Akun pemilik dan tim tidak disentuh.
const args = process.argv.slice(2);
const kind = args.find((a) => a.startsWith('--jenis='))?.slice(8);
const activate = args.includes('--aktifkan');
try {
  if (!kind || args.some((a) => !/^(--jenis=.+|--aktifkan|--konfirmasi=.+)$/.test(a)))
    throw new Error('Opsi: --jenis=asesor|publik --konfirmasi=<nama database> [--aktifkan].');
  if (!config.databaseUrl) throw new Error('DATABASE_URL belum diisi.');
  const database = decodeURIComponent(new URL(config.databaseUrl).pathname.slice(1));
  console.log(`Target database: ${database}`);
  if (!args.includes(`--konfirmasi=${database}`))
    throw new Error(`Tambahkan --konfirmasi=${database} untuk menulis ke database ini.`);
  const account = readExtraAccount(process.env, kind);
  const masked = account.email.replace(/^(.).*@/, '$1***@');
  if (activate) {
    // Aktif hanya bila datanya sudah diarahkan ke database sendiri.
    if (!parseTenantDatabases(config.tenantDatabases, config.databaseUrl).has(account.email))
      throw new Error(`Email akun ${kind} belum ada di TENANT_DATABASES. Akun tetap nonaktif.`);
    const result = await pool.query(
      'UPDATE users SET is_active=true WHERE lower(btrim(email))=$1 AND is_active=false RETURNING id',
      [account.email],
    );
    console.log(result.rowCount ? `Akun ${kind} ${masked} diaktifkan.` : `Akun ${kind} ${masked} tidak ditemukan atau sudah aktif.`);
  } else {
    const hash = await bcrypt.hash(account.password, config.bcryptRounds);
    const id = await transaction(pool, (c) => insertNewAccount(c, account, hash, false));
    console.log(`Akun ${kind} ${masked} dibuat NONAKTIF (id ${id}). Buat branch database sesudah semua akun dibuat.`);
  }
} catch (e) {
  console.error(`Gagal: ${e.message}`);
  process.exitCode = 1;
} finally {
  await pool.end();
}
