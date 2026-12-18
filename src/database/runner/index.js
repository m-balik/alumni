/**
 * Startup database tasks — a server has nobody at a terminal to run them.
 *
 *  waitForDatabase   retry while the database container is still starting
 *  migrate           run the migrations that have not run yet (idempotent)
 *  seedDemo          fill an EMPTY database with demo rows (SEED_DEMO=true only)
 *  bootstrapAdmin    make sure ADMIN_EMAIL exists and is an admin
 *
 * The bookkeeping table is the same "SequelizeMeta" that sequelize-cli uses,
 * so `npm run migrate` and the startup runner never disagree.
 */
const fs = require('fs');
const path = require('path');
const { Sequelize } = require('sequelize');

const MIGRATIONS = path.join(__dirname, '..', 'migrations');
const SEEDERS = path.join(__dirname, '..', 'seeders');

const log = (...args) => { if (process.env.NODE_ENV !== 'test') console.log(...args); };
const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

async function waitForDatabase(sequelize, { tries = 10, delayMs = 3000 } = {}) {
  for (let attempt = 1; attempt <= tries; attempt += 1) {
    try {
      await sequelize.authenticate();
      log(`[db]  connected (attempt ${attempt})`);
      return;
    } catch (err) {
      if (attempt === tries) throw err;
      log(`[db]  not ready (${err.message}); retry ${attempt}/${tries - 1} in ${delayMs / 1000}s`);
      await sleep(delayMs);
    }
  }
}

async function migrate(sequelize) {
  const qi = sequelize.getQueryInterface();
  await sequelize.query('CREATE TABLE IF NOT EXISTS "SequelizeMeta" (name VARCHAR(255) NOT NULL PRIMARY KEY);');

  const files = fs.readdirSync(MIGRATIONS).filter((f) => f.endsWith('.js')).sort();
  const [rows] = await sequelize.query('SELECT name FROM "SequelizeMeta";');
  const done = new Set(rows.map((r) => r.name));
  const pending = files.filter((f) => !done.has(f));
  for (const file of pending) {
    log(`[db]  migrating ${file}`);
    // eslint-disable-next-line global-require, import/no-dynamic-require
    const migration = require(path.join(MIGRATIONS, file));
    await migration.up(qi, Sequelize);
    await sequelize.query('INSERT INTO "SequelizeMeta" (name) VALUES (:name);', { replacements: { name: file } });
  }
  if (!pending.length) log('[db]  migrations up to date');
  return pending;
}

async function seedDemo(sequelize, User) {
  if ((await User.count()) > 0) {
    log('[db]  demo seed skipped: the database already has users');
    return false;
  }
  const files = fs.readdirSync(SEEDERS).filter((f) => f.endsWith('.js')).sort();
  for (const file of files) {
    log(`[db]  seeding ${file}`);
    // eslint-disable-next-line global-require, import/no-dynamic-require
    await require(path.join(SEEDERS, file)).up(sequelize.getQueryInterface(), Sequelize);
  }
  return true;
}

async function bootstrapAdmin(User, { email, password, name }) {
  if (!email || !password) return null;
  const existing = await User.oneByEmail(email);
  if (existing) {
    if (existing.role !== 'admin' || !existing.email_verified_at) {
      existing.role = 'admin';
      existing.email_verified_at = existing.email_verified_at || new Date();
      await existing.save();
      log(`[auth] ${email} promoted to admin`);
    }
    return existing;
  }
  const admin = await User.register({ name, email, password }, { role: 'admin', verified: true });
  log(`[auth] admin ${email} created`);
  return admin;
}

module.exports = { waitForDatabase, migrate, seedDemo, bootstrapAdmin };
