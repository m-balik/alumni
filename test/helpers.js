/**
 * Test harness: a real PostgreSQL test database, a real HTTP server on a random port,
 * a fake mail transport (an in-memory outbox) and no captcha.
 *
 * The test database is DB_NAME_TEST (default: <DB_NAME>_test). It is emptied and migrated
 * once per test file, so every file starts from the same state.
 */
process.env.NODE_ENV = 'test';
process.env.MAIL_HOST = '';
process.env.TURNSTILE_SECRET_KEY = '';
process.env.TELEGRAM_BOT_TOKEN = '';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-that-is-long-enough-for-hs256';
require('dotenv').config();

const { Client } = require('pg');

const outbox = [];

async function ensureDatabase() {
  if (process.env.DATABASE_URL) return;
  const database = process.env.DB_NAME_TEST || `${process.env.DB_NAME}_test`;
  const client = new Client({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT || 5432),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: 'postgres',
  });
  await client.connect();
  try {
    const { rowCount } = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [database]);
    if (!rowCount) await client.query(`CREATE DATABASE "${database.replace(/"/g, '')}"`);
  } finally {
    await client.end();
  }
}

async function start() {
  await ensureDatabase();
  /* eslint-disable global-require */
  const { sequelize, User } = require('../src/models');
  const runner = require('../src/database/runner');
  const mail = require('../src/services/mailService');
  const app = require('../src/app');
  /* eslint-enable global-require */

  await sequelize.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await runner.migrate(sequelize);

  mail.useTransport({
    async sendMail(message) {
      outbox.push(message);
      return { messageId: `<fake-${outbox.length}@test>` };
    },
    async verify() { return true; },
  });

  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const base = `http://127.0.0.1:${server.address().port}`;

  /** JSON request; returns { status, body, headers } */
  async function api(method, path, { body, token, headers = {} } = {}) {
    const res = await fetch(base + path, {
      method,
      redirect: 'manual',
      headers: {
        ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        accept: 'application/json',
        ...headers,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    let parsed = text;
    try { parsed = text ? JSON.parse(text) : null; } catch { /* html */ }
    return { status: res.status, body: parsed, headers: res.headers };
  }

  async function page(path, { headers = {} } = {}) {
    const res = await fetch(base + path, { redirect: 'manual', headers: { accept: 'text/html', ...headers } });
    return { status: res.status, text: await res.text(), headers: res.headers };
  }

  let counter = 0;
  /** a verified user straight in the database; returns { user, token, password } */
  async function member({ role = 'graduate', verified = true, password = 'Secret-pass-1' } = {}) {
    counter += 1;
    const user = await User.register(
      { name: `Test ${role} ${counter}`, email: `${role}${counter}.${Date.now()}@test.local`, password },
      { role, verified },
    );
    const login = verified ? await api('POST', '/api/login', { body: { email: user.email, password } }) : null;
    return { user, password, token: login && login.body.token };
  }

  const lastMailTo = (email) => [...outbox].reverse().find((m) => m.to === email);
  const tokenIn = (message) => {
    const match = /token=([\w%-]+)/.exec(message.text);
    return match && decodeURIComponent(match[1]);
  };

  async function stop() {
    await new Promise((resolve) => { server.close(resolve); });
    await sequelize.close();
  }

  return { base, api, page, member, outbox, lastMailTo, tokenIn, stop, User };
}

module.exports = { start };
