import { mkdirSync, readFileSync, renameSync, rmSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import dotenv from 'dotenv';
import { backupConnectionEnv } from './backup-connection.js';

// Backup only: this script never runs migrations or changes database contents.
const cwd = fileURLToPath(new URL('../', import.meta.url));
const dumpBin = process.env.PG_DUMP_BIN || 'pg_dump';
const restoreBin = process.env.PG_RESTORE_BIN ||
  (dumpBin.includes('/') ? join(dirname(dumpBin), 'pg_restore') : 'pg_restore');
let partial;

try {
  if (process.argv.slice(2).some((arg) => arg !== '--check'))
    throw new Error('Opsi yang tersedia hanya --check.');
  const check = spawnSync(process.execPath, ['tools/deploy-staging.js', '--check'], {
    cwd, stdio: 'inherit', timeout: 30000,
  });
  if (check.status !== 0) throw new Error('Pemeriksaan konfigurasi staging gagal.');
  for (const bin of [dumpBin, restoreBin]) {
    const version = spawnSync(bin, ['--version'], { encoding: 'utf8', timeout: 10000 });
    if (version.status !== 0) throw new Error('pg_dump/pg_restore tidak tersedia. Atur PG_DUMP_BIN dan PG_RESTORE_BIN.');
    console.log(version.stdout.trim());
  }
  if (!process.argv.includes('--check')) {
    process.umask(0o077);
    const config = dotenv.parse(readFileSync(join(cwd, '.env.staging')));
    const directory = join(cwd, '.staging-backups');
    mkdirSync(directory, { recursive: true, mode: 0o700 });
    const target = join(directory, `staging-${new Date().toISOString().replaceAll(':', '-')}.dump`);
    partial = `${target}.partial`;
    // The connection string stays in the child environment, never CLI arguments/logs.
    const result = spawnSync(dumpBin, ['--format=custom', '--no-password', '--no-owner', '--no-acl', '--file', partial], {
      cwd, encoding: 'utf8', timeout: 600000,
      env: backupConnectionEnv(config.DATABASE_URL),
    });
    if (result.status !== 0) {
      const versions = result.stderr?.match(/server version: ([\d.]+).*pg_dump version: ([\d.]+)/s);
      if (versions) throw new Error(`Database PostgreSQL ${versions[1]} memerlukan pg_dump yang sesuai; terpasang ${versions[2]}. Atur PG_DUMP_BIN ke versi server atau lebih baru.`);
      if (/could not translate host name|could not resolve|Name or service not known/i.test(result.stderr || ''))
        throw new Error('Host database staging tidak dapat ditemukan (DNS). Periksa jaringan dan host DATABASE_URL.');
      if (/password authentication failed|no password supplied/i.test(result.stderr || ''))
        throw new Error('Autentikasi database staging gagal. Periksa kredensial DATABASE_URL.');
      if (/timeout|timed out/i.test(result.stderr || '') || result.error?.code === 'ETIMEDOUT')
        throw new Error('Koneksi/backup staging melewati batas waktu. Periksa jaringan sebelum mengulang.');
      if (/SSL|certificate/i.test(result.stderr || ''))
        throw new Error('Koneksi SSL staging gagal. Periksa konfigurasi sertifikat; jangan menonaktifkan SSL.');
      throw new Error('Backup gagal. Periksa koneksi database dan versi pg_dump. Tidak ada migrasi yang dijalankan.');
    }
    const listing = spawnSync(restoreBin, ['--list', partial], { encoding: 'utf8', timeout: 30000 });
    if (listing.status !== 0 || !listing.stdout.includes('TABLE DATA') || statSync(partial).size === 0)
      throw new Error('Arsip backup tidak lolos pemeriksaan daftar isi.');
    renameSync(partial, target);
    partial = undefined;
    console.log(`Backup tersimpan: ${target}`);
    console.log('Daftar isi arsip valid. Ini belum merupakan pengujian restore penuh.');
  } else {
    console.log('Pemeriksaan lokal selesai; belum membuat backup atau menghubungi database.');
  }
} catch (error) {
  console.error(error.code ? `Backup gagal (${error.code}).` : error.message);
  process.exitCode = 1;
} finally {
  if (partial) rmSync(partial, { force: true });
}
