import pg from 'pg';
import { attachDatabasePool } from '@vercel/functions';
import config, { parseTenantDatabases } from '../api/config.js';

let pools;
// Satu pool per akun terpisah, dibuat sekali; pengaturan sama dengan pool utama.
export default function tenantPools() {
  if (pools) return pools;
  pools = new Map();
  for (const [email, connectionString] of parseTenantDatabases(config.tenantDatabases, config.databaseUrl)) {
    const pool = new pg.Pool({
      connectionString,
      connectionTimeoutMillis: 5000,
      idleTimeoutMillis: 5000,
      statement_timeout: 10000,
      query_timeout: 12000,
    });
    pool.on('error', (error) => console.error('Tenant database connection error:', error.code || error.name));
    attachDatabasePool(pool);
    pools.set(email, pool);
  }
  return pools;
}
