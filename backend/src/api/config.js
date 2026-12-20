import 'dotenv/config';
import { readAiTimeouts } from './ai-config.js';
const integer = (key, fallback, min = 1, max = 2147483647) => {
  const n = Number(process.env[key] ?? fallback);
  if (!Number.isInteger(n) || n < min || n > max)
    throw new Error(`Environment ${key} tidak valid.`);
  return n;
};
const config = {
  env: process.env.NODE_ENV || 'development',
  port: integer('PORT', 3000),
  host: process.env.HOST || '0.0.0.0',
  trustProxy: integer('TRUST_PROXY_HOPS', 0, 0, 3),
  databaseUrl: process.env.DATABASE_URL,
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '1h',
  bcryptRounds: integer('BCRYPT_SALT_ROUNDS', 10, 10, 15),
  timezone: process.env.BUSINESS_TIMEZONE || 'Asia/Makassar',
  corsOrigins: (process.env.CORS_ORIGIN || 'http://localhost:5173')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  ai: {
    baseUrl: (process.env.AE_BASE_URL || 'http://localhost:8000').replace(/\/+$/, ''),
    apiKey: process.env.AE_API_KEY || '',
    ...readAiTimeouts(process.env),
    // Pemanasan hanya untuk AE yang dideploy (HTTPS); lokal dan tes tidak memanggil /health.
    warmup: /^https:\/\//.test(process.env.AE_BASE_URL || ''),
  },
  historyDays: integer('PREDICTION_HISTORY_WINDOW_DAYS', 56, 1, 366),
  minHistoryDays: integer('PREDICTION_MIN_HISTORY_DAYS', 7, 1, 366),
  uploadMaxBytes: integer('UPLOAD_MAX_BYTES', 4194304, 1, 5242880),
  uploadMaxRows: integer('UPLOAD_MAX_ROWS', 10000, 1, 10000),
  insightsFile: process.env.INSIGHTS_FILE || null,
  tenantDatabases: process.env.TENANT_DATABASES || '',
};
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Identitas database tanpa kredensial; host pooled dan langsung dianggap sama.
export function databaseIdentity(value) {
  const url = new URL(value);
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || !url.hostname || url.pathname.length < 2)
    throw new Error('bukan URL PostgreSQL');
  return `${url.hostname.replace('-pooler.', '.')}${url.pathname}`;
}
// Akun tertentu (tim, asesor) diarahkan ke database sendiri: {"email":"postgres://..."}.
export function parseTenantDatabases(raw, mainUrl) {
  const tenants = new Map();
  if (!raw?.trim()) return tenants;
  let entries;
  try {
    entries = JSON.parse(raw);
  } catch {
    throw new Error('TENANT_DATABASES harus berupa JSON {"email":"url database"}.');
  }
  if (!entries || typeof entries !== 'object' || Array.isArray(entries))
    throw new Error('TENANT_DATABASES harus berupa JSON {"email":"url database"}.');
  const seen = new Set();
  let main;
  try {
    main = mainUrl ? databaseIdentity(mainUrl) : null;
  } catch {
    throw new Error('DATABASE_URL tidak valid.');
  }
  for (const [rawEmail, url] of Object.entries(entries)) {
    const email = rawEmail.trim().toLowerCase();
    let identity;
    try {
      identity = databaseIdentity(url);
    } catch {
      throw new Error('TENANT_DATABASES berisi URL database yang tidak valid.');
    }
    if (!EMAIL.test(email) || tenants.has(email))
      throw new Error('TENANT_DATABASES berisi email yang tidak valid atau ganda.');
    if (identity === main || seen.has(identity))
      throw new Error('Setiap akun di TENANT_DATABASES wajib memakai database sendiri, berbeda dari DATABASE_URL.');
    seen.add(identity);
    tenants.set(email, url);
  }
  return tenants;
}
export function validateConfig() {
  if (!config.databaseUrl || !config.jwtSecret || config.jwtSecret.length < 32)
    throw new Error('DATABASE_URL dan JWT_SECRET (minimal 32 karakter) wajib diisi.');
  new Intl.DateTimeFormat('en-CA', { timeZone: config.timezone });
  if (config.minHistoryDays > config.historyDays)
    throw new Error('Minimum riwayat melebihi window.');
  parseTenantDatabases(config.tenantDatabases, config.databaseUrl);
}
export default config;
