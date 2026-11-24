import config, { validateConfig } from './v12/config.js';
import pool from './database/pool.js';
import createApplication from './v12/app.js';
export default function createApp(options = {}) {
  validateConfig();
  return createApplication({ db: pool, config, ...options });
}
