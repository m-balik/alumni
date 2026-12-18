/**
 * The process: prepare the database, then listen.
 * On a server nobody runs `npm run migrate` by hand, so startup does it.
 */
const settings = require('./config/settings');
const app = require('./app');
const { sequelize, User } = require('./models');
const runner = require('./database/runner');

async function start() {
  try {
    await runner.waitForDatabase(sequelize);
    await runner.migrate(sequelize);
    if (settings.seedDemo) await runner.seedDemo(sequelize, User);
    await runner.bootstrapAdmin(User, settings.admin);
  } catch (err) {
    console.error('[db]  startup failed:', err.message);
    process.exit(1);
  }

  // 0.0.0.0: reachable from outside the container; $PORT: chosen by the platform
  const server = app.listen(settings.port, '0.0.0.0', () => {
    console.log(`[app] NexGraduate (${settings.env}) on http://localhost:${settings.port}`);
    console.log(`[app] Swagger UI on http://localhost:${settings.port}/api/swagger`);
  });

  const shutdown = (signal) => {
    console.log(`[app] ${signal} received, closing`);
    server.close(async () => {
      await sequelize.close().catch(() => {});
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 10000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

start();
