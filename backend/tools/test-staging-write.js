import { readFileSync, mkdirSync, writeFileSync, readdirSync, unlinkSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import dotenv from 'dotenv';
import pg from 'pg';
import { STAGING_BASE, RUN_ID, StagingCheckError, identity, validateStaging, runWriteSuite, cleanupFixture, safeError, withFreshConnection } from './staging-write-suite.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const journalDir = join(root, '.staging-write-tests');

async function main() {
  const args = process.argv.slice(2);
  const checkOnly = args.length === 1 && args[0] === '--check';
  const cleanupOnly = args.length === 2 && args[0] === '--cleanup' && RUN_ID.test(args[1]);
  if (args.length && !checkOnly && !cleanupOnly) throw new StagingCheckError('Gunakan tanpa opsi, --check, atau --cleanup <run-id>.');
  // Only these files supply configuration; inherited DATABASE_URL/owner credentials are never used.
  const staging = dotenv.parse(readFileSync(join(root, '.env.staging')));
  const local = dotenv.parse(readFileSync(join(root, '.env')));
  validateStaging(staging, local, process.env.SMOKE_BASE_URL);
  console.log(`Target tetap: ${STAGING_BASE}`);
  if (checkOnly) { console.log('Konfigurasi valid. Tidak ada koneksi jaringan atau perubahan database.'); return; }
  mkdirSync(journalDir, { recursive: true, mode: 0o700 });
  const database = createHash('sha256').update(identity(staging.DATABASE_URL)).digest('hex');
  const pending = readdirSync(journalDir).filter(name => name.endsWith('.json'));
  if (!cleanupOnly && pending.length) throw new StagingCheckError(`Ada run belum dibersihkan. Jalankan npm run test:staging:write -- --cleanup ${pending[0].replace(/\.json$/, '')}`);
  const runId = cleanupOnly ? args[1] : randomUUID();
  const journalPath = join(journalDir, `${runId}.json`);
  if (cleanupOnly) {
    const journal = JSON.parse(readFileSync(journalPath, 'utf8'));
    if (journal.runId !== runId || journal.database !== database || journal.target !== STAGING_BASE) throw new StagingCheckError('Jurnal tidak cocok dengan run/database staging ini.');
  }
  const createClient = () => {
    const client = new pg.Client({ connectionString: staging.DATABASE_URL, connectionTimeoutMillis: 10000,
      keepAlive: true, keepAliveInitialDelayMillis: 10000,
      statement_timeout: 15000, query_timeout: 20000, lock_timeout: 5000 });
    client.on('error', error => console.error(`Koneksi database: ${safeError(error)}`));
    return client;
  };
  const controller = new AbortController();
  const interrupt = () => controller.abort();
  process.on('SIGINT', interrupt); process.on('SIGTERM', interrupt);
  let journalWritten = cleanupOnly, failed = false, passed = 0;
  try {
    controller.signal.throwIfAborted();
    if (!cleanupOnly) {
      await withFreshConnection(createClient, async db => {
        writeFileSync(journalPath, JSON.stringify({ runId, database, target: STAGING_BASE, createdAt: new Date().toISOString() }), { mode: 0o600, flag: 'wx' });
        journalWritten = true;
        console.log(`Run ID: ${runId}`);
        console.log('Membuat akun/produk sementara; data penjualan dan log impor dibersihkan setelah tes.');
        passed = await runWriteSuite({ db, secret: staging.JWT_SECRET, runId, signal: controller.signal });
      });
    }
  } catch (error) { failed = true; console.error(`FAIL ${safeError(error)}`); }
  finally {
    if (journalWritten) {
      try {
        // A failed run may leave its connection unusable. Cleanup always reconnects,
        // without replaying any HTTP writes or dropping the recovery journal early.
        await withFreshConnection(createClient, db => cleanupFixture(db, runId));
        unlinkSync(journalPath);
        console.log('PASS cleanup: akun, produk, penjualan, dan log impor milik run ini sudah tidak ada.');
      } catch (error) {
        failed = true;
        console.error(`FAIL cleanup: ${safeError(error)}`);
        console.error(`Pemulihan: npm run test:staging:write -- --cleanup ${runId}`);
      }
    }
    process.removeListener('SIGINT', interrupt); process.removeListener('SIGTERM', interrupt);
  }
  if (failed) { console.log('Result: FAILED. Tes belum lengkap; periksa baris FAIL dan status cleanup.'); process.exitCode = 1; }
  else console.log(cleanupOnly ? 'Cleanup selesai.' : `Result: ${passed} checks passed; cleanup passed. Tidak memanggil prediksi atau AE.`);
}
main().catch(error => { console.error(`FAIL ${safeError(error)}`); process.exitCode = 1; });
