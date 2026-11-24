import createApp from './app.js';
import config from './v12/config.js';
import pool from './database/pool.js';
const app = createApp();
const recover = () => app.locals.predictions.recover().catch((e) => console.error('Recovery failed:', e.code || e.name));
await recover();
const server = app.listen(config.port, () => console.log(`Bananettes API v1.2 running on port ${config.port}`));
const timer = setInterval(recover, 30000); timer.unref();
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { clearInterval(timer); server.close(async () => { await pool.end(); process.exit(0); }); });
