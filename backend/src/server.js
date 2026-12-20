import createApp from './app.js';
import config from './api/config.js';
import pool from './database/pool.js';
import tenantPools from './database/tenants.js';
const app = createApp();
const recover = () =>
  Promise.all(
    app.locals.allPredictions.map((p) =>
      p.recover().catch((e) => console.error('Recovery failed:', e.code || e.name)),
    ),
  );
await recover();
const server = app.listen(config.port, config.host, (error) => {
  // Express 5 meneruskan error listen (mis. EADDRINUSE) ke callback ini
  if (error) {
    console.error(
      `Gagal menjalankan server di port ${config.port}: ${error.code || error.message}`,
    );
    process.exit(1);
  }
  console.log(`Bananettes API v1.5 running on port ${config.port}`);
});
const timer = setInterval(recover, 30000);
timer.unref();
for (const signal of ['SIGINT', 'SIGTERM'])
  process.on(signal, () => {
    clearInterval(timer);
    server.close(async () => {
      await Promise.all([pool, ...tenantPools().values()].map((p) => p.end()));
      process.exit(0);
    });
  });
