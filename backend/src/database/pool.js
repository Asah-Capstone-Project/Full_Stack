import pg from 'pg';
import config from '../api/config.js';
pg.types.setTypeParser(1082, (value) => value);
// NUMERIC and BIGINT retain pg string representation: never lose money precision.
const pool = new pg.Pool({
  connectionString: config.databaseUrl,
  connectionTimeoutMillis: 5000,
  statement_timeout: 10000,
});
pool.on('error', (error) => console.error('Database connection error:', error.code || error.name));
export default pool;
