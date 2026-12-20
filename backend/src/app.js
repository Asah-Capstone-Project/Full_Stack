import config, { validateConfig } from './api/config.js';
import pool from './database/pool.js';
import tenantPools from './database/tenants.js';
import createApplication from './api/app.js';
export default function createApp(options = {}) {
  validateConfig();
  return createApplication({ db: pool, tenants: tenantPools(), config, ...options });
}
