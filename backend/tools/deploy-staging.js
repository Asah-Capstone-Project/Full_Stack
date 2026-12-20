import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import dotenv from 'dotenv';
import { aiTimeoutEnvironment, readAiTimeouts } from '../src/api/ai-config.js';
import { validateAeEnvironment } from './ae-contract-suite.js';
import { parseTenantDatabases } from '../src/api/config.js';

// Target is explicit on every Vercel command; the production .vercel link stays intact.
const cwd = fileURLToPath(new URL('../', import.meta.url));
const project = 'bananettes-spk-api-staging';
const scope = 'dirandd';
const readEnv = (file) => dotenv.parse(readFileSync(new URL(`../${file}`, import.meta.url)));

try {
  if (process.argv.slice(2).some((arg) => !['--check', '--require-ae'].includes(arg))) throw new Error('Opsi yang tersedia: --check dan --require-ae.');
  const staging = readEnv('.env.staging');
  const aiTimeouts = readAiTimeouts(staging);
  if (process.argv.includes('--require-ae')) validateAeEnvironment(staging);
  let local = {};
  try { local = readEnv('.env'); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  for (const key of ['DATABASE_URL', 'DATABASE_URL_POOLED', 'JWT_SECRET', 'SEED_OWNER_EMAIL', 'SEED_OWNER_PASSWORD', 'CORS_ORIGIN']) {
    if (!staging[key]?.trim()) throw new Error(`${key} belum diisi di .env.staging.`);
  }
  const direct = new URL(staging.DATABASE_URL);
  const pooled = new URL(staging.DATABASE_URL_POOLED);
  const databaseIdentity = (url) => `${url.hostname.replace('-pooler.', '.')}${url.pathname}`;
  if (!['postgres:', 'postgresql:'].includes(pooled.protocol) || !pooled.hostname.includes('-pooler.') ||
      databaseIdentity(direct) !== databaseIdentity(pooled) || !['require', 'verify-full'].includes(pooled.searchParams.get('sslmode'))) {
    throw new Error('Koneksi langsung dan pooled staging harus menunjuk database Neon yang sama dengan SSL aktif.');
  }
  if (local.DATABASE_URL && databaseIdentity(new URL(local.DATABASE_URL)) === databaseIdentity(pooled)) {
    throw new Error('Database staging masih sama dengan database di .env. Deployment dihentikan.');
  }
  // Akun terpisah: TENANT_DATABASES (langsung) untuk alat lokal, *_POOLED untuk Vercel.
  const tenantsDirect = parseTenantDatabases(staging.TENANT_DATABASES, staging.DATABASE_URL);
  const tenantsPooled = parseTenantDatabases(staging.TENANT_DATABASES_POOLED, staging.DATABASE_URL);
  if (tenantsDirect.size !== tenantsPooled.size) throw new Error('TENANT_DATABASES dan TENANT_DATABASES_POOLED harus berisi akun yang sama.');
  for (const [email, url] of tenantsPooled) {
    const pooledUrl = new URL(url);
    if (!tenantsDirect.has(email) || !pooledUrl.hostname.includes('-pooler.') ||
        databaseIdentity(new URL(tenantsDirect.get(email))) !== databaseIdentity(pooledUrl) ||
        !['require', 'verify-full'].includes(pooledUrl.searchParams.get('sslmode')))
      throw new Error('Database akun terpisah: koneksi langsung dan pooled harus sama, pooled lewat -pooler, dan SSL aktif.');
  }
  if (staging.JWT_SECRET.length < 32 || staging.JWT_SECRET === local.JWT_SECRET) {
    throw new Error('JWT_SECRET staging harus minimal 32 karakter dan berbeda dari .env.');
  }
  const tracked = spawnSync('git', ['ls-files', '--error-unmatch', '--', '.env.staging'], { cwd, encoding: 'utf8' });
  if (tracked.status !== 1) throw new Error('Pastikan .env.staging tidak dilacak Git.');
  const ignored = spawnSync('git', ['check-ignore', '--quiet', '.env.staging'], { cwd });
  if (ignored.status !== 0) throw new Error('.env.staging harus diabaikan Git sebelum deployment.');

  const runtime = {
    DATABASE_URL: staging.DATABASE_URL_POOLED,
    JWT_SECRET: staging.JWT_SECRET,
    NODE_ENV: 'production',
    JWT_EXPIRES_IN: staging.JWT_EXPIRES_IN || '1h',
    CORS_ORIGIN: staging.CORS_ORIGIN,
    BUSINESS_TIMEZONE: staging.BUSINESS_TIMEZONE || 'Asia/Makassar',
    TRUST_PROXY_HOPS: '1',
    UPLOAD_MAX_BYTES: staging.UPLOAD_MAX_BYTES || '4194304',
    UPLOAD_MAX_ROWS: staging.UPLOAD_MAX_ROWS || '10000',
    PREDICTION_MIN_HISTORY_DAYS: staging.PREDICTION_MIN_HISTORY_DAYS || '7',
    PREDICTION_HISTORY_WINDOW_DAYS: staging.PREDICTION_HISTORY_WINDOW_DAYS || '56',
    ...aiTimeoutEnvironment(aiTimeouts),
    ...(staging.AE_BASE_URL ? { AE_BASE_URL: staging.AE_BASE_URL } : {}),
    ...(staging.AE_API_KEY ? { AE_API_KEY: staging.AE_API_KEY } : {}),
    ...(tenantsPooled.size ? { TENANT_DATABASES: staging.TENANT_DATABASES_POOLED } : {}),
  };
  const secretKeys = new Set(['DATABASE_URL', 'JWT_SECRET', 'AE_API_KEY', 'TENANT_DATABASES']);
  const cliEnv = { ...process.env, NO_COLOR: '1', VERCEL_TELEMETRY_DISABLED: '1' };
  for (const key of [...Object.keys(local), ...Object.keys(staging), 'VERCEL_PROJECT_ID', 'VERCEL_ORG_ID']) delete cliEnv[key];
  // Values go through stdin only. Redact known secrets from any CLI error output.
  const secrets = [staging, local].flatMap((env) => Object.entries(env)
    .filter(([key, value]) => /PASSWORD|SECRET|DATABASE_URL|API_KEY|TENANT_DATABASES/.test(key) && value)
    .flatMap(([, value]) => [value, encodeURIComponent(value)]))
    .concat([...tenantsDirect.values(), ...tenantsPooled.values()].flatMap((value) => [value, encodeURIComponent(value)]));
  const redact = (value) => secrets.reduce((text, secret) => text.replaceAll(secret, '[REDACTED]'), value);
  function vercel(args, input) {
    const result = spawnSync('npx', ['--yes', 'vercel@68.0.0', ...args, '--scope', scope, '--non-interactive'], {
      cwd, env: cliEnv, input, encoding: 'utf8', timeout: 600000, maxBuffer: 8 * 1024 * 1024,
    });
    if (result.error || result.status !== 0) {
      const detail = redact(`${result.stderr || ''}\n${result.stdout || ''}`).trim();
      throw new Error(`Vercel ${args.slice(0, 2).join(' ')} gagal (exit ${result.status ?? result.error?.code}).\n${detail}`);
    }
    return result.stdout;
  }

  console.log(`Target: ${scope}/${project}; environment production milik proyek staging.`);
  console.log(`Konfigurasi valid: ${Object.keys(runtime).join(', ')}.`);
  console.log('DATABASE_URL memakai pooled staging; TRUST_PROXY_HOPS=1 untuk Vercel.');
  console.log(tenantsPooled.size ? `Akun dengan database terpisah: ${tenantsPooled.size}.` : 'Tidak ada akun dengan database terpisah.');
  console.log('Kredensial seed hanya dipakai untuk uji login, tidak diunggah sebagai variabel Vercel.');
  if (!staging.AE_BASE_URL || ['localhost', '127.0.0.1', '::1', '[::1]'].includes(new URL(staging.AE_BASE_URL).hostname)) {
    console.log('AE masih lokal/belum tersedia; deployment ini belum memverifikasi integrasi AI asli.');
  }
  if (!staging.AE_API_KEY?.trim()) console.log('AE_API_KEY belum diisi; gunakan --require-ae untuk rilis yang mensyaratkan konfigurasi AE.');
  if (!process.argv.includes('--check')) {
    // Confirm the existing project before the first write; never create one implicitly.
    vercel(['project', 'inspect', project, '--json']);
    console.log('Proyek staging ditemukan. Memasang variabel runtime...');
    for (const [key, value] of Object.entries(runtime)) {
      vercel(['env', 'add', key, '--environment', 'production', '--project', project,
        '--type', secretKeys.has(key) ? 'secret' : 'config', '--force', '--yes'], value);
      console.log(`OK ${key}`);
    }
    console.log('Memulai deployment staging...');
    const output = vercel(['deploy', '--prod', '--project', project, '--yes', '--json']);
    const payload = JSON.parse(output);
    const strings = [];
    function collect(value) {
      if (typeof value === 'string') strings.push(value);
      else if (Array.isArray(value)) value.forEach(collect);
      else if (value && typeof value === 'object') Object.values(value).forEach(collect);
    }
    collect(payload);
    const urls = strings.filter((value) => /^(https:\/\/)?[a-z0-9-]+\.vercel\.app\/?$/.test(value))
      .map((value) => new URL(value.startsWith('https://') ? value : `https://${value}`))
      .filter((url) => url.hostname === `${project}.vercel.app` || url.hostname.startsWith(`${project}-`));
    const url = urls.find((candidate) => candidate.hostname === `${project}.vercel.app`) || urls[0];
    if (!url) throw new Error('Deploy selesai, tetapi URL staging tidak ditemukan dalam hasil CLI. Periksa dashboard Vercel sebelum menguji API.');
    const base = `${url.origin}/api/v1`;
    console.log(`Deployment selesai: ${base}`);
    console.log('Menjalankan pemeriksaan API staging...');
    const smoke = spawnSync(process.execPath, ['tools/smoke-deployed.js'], {
      cwd, env: { ...cliEnv, SMOKE_BASE_URL: base, SMOKE_EMAIL: staging.SEED_OWNER_EMAIL,
        SMOKE_PASSWORD: staging.SEED_OWNER_PASSWORD, SMOKE_ORIGIN: staging.CORS_ORIGIN.split(',')[0].trim() },
      stdio: 'inherit', timeout: 900000,
    });
    if (smoke.error || smoke.status !== 0) throw new Error(`Deployment selesai, tetapi pemeriksaan API belum lulus. Lihat hasil pemeriksaan di atas.\nUntuk memeriksa build: npx vercel inspect ${url.origin} --logs --scope ${scope}`);
    console.log(`Selesai. API staging: ${base}`);
  } else {
    console.log('Pemeriksaan lokal selesai. Tidak ada koneksi jaringan atau perubahan Vercel.');
  }
} catch (error) {
  // Do not dump error objects: invalid URL errors may contain connection strings.
  console.error(error.code === 'ERR_INVALID_URL' ? 'Format URL di konfigurasi tidak valid.' : error.message);
  process.exitCode = 1;
}
