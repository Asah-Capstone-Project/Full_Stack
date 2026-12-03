import 'dotenv/config';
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
    forecastTimeout: integer('AI_FORECAST_TIMEOUT_MS', 30000),
    forecastRetries: integer('AI_FORECAST_MAX_RETRIES', 1, 0, 1),
    explanationTimeout: integer('AI_EXPLANATION_TIMEOUT_MS', 20000),
    totalTimeout: integer('AI_TOTAL_TIMEOUT_MS', 90000, 1, 90000),
  },
  historyDays: integer('PREDICTION_HISTORY_WINDOW_DAYS', 56, 1, 366),
  minHistoryDays: integer('PREDICTION_MIN_HISTORY_DAYS', 7, 1, 366),
  uploadMaxBytes: integer('UPLOAD_MAX_BYTES', 4194304, 1, 5242880),
  uploadMaxRows: integer('UPLOAD_MAX_ROWS', 10000, 1, 10000),
  insightsFile: process.env.INSIGHTS_FILE || null,
};
export function validateConfig() {
  if (!config.databaseUrl || !config.jwtSecret || config.jwtSecret.length < 32)
    throw new Error('DATABASE_URL dan JWT_SECRET (minimal 32 karakter) wajib diisi.');
  new Intl.DateTimeFormat('en-CA', { timeZone: config.timezone });
  if (config.minHistoryDays > config.historyDays)
    throw new Error('Minimum riwayat melebihi window.');
}
export default config;
