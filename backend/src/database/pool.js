import pg from 'pg';
import { attachDatabasePool } from '@vercel/functions';
import config from '../api/config.js';
pg.types.setTypeParser(1082, (value) => value);
// NUMERIC and BIGINT retain pg string representation: never lose money precision.
const pool = new pg.Pool({
  connectionString: config.databaseUrl,
  connectionTimeoutMillis: 5000,
  // Koneksi idle ditutup cepat agar tidak basi saat instance Vercel tidur.
  idleTimeoutMillis: 5000,
  statement_timeout: 10000,
  // Batas sisi klien sedikit di atas statement_timeout untuk soket yang putus diam-diam.
  query_timeout: 12000,
});
pool.on('error', (error) => console.error('Database connection error:', error.code || error.name));
// Hanya aktif di Vercel Fluid compute; tanpa efek di lokal dan tes.
attachDatabasePool(pool);
export default pool;
