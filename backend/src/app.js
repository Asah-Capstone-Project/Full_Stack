import config, { validateConfig } from './api/config.js';
import pool from './database/pool.js';
import createApplication from './api/app.js';
export default function createApp(options = {}) {
  validateConfig();
  return createApplication({ db: pool, config, ...options });
}
