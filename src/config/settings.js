/**
 * Every setting the app reads from the environment, in one place.
 * Locally the values come from .env; on a server the platform injects them.
 */
require('dotenv').config();

const env = process.env.NODE_ENV || 'development';
const isProduction = env === 'production';

const jwtSecret = process.env.JWT_SECRET || (isProduction ? '' : 'dev-only-insecure-secret-change-me');
if (!jwtSecret) {
  throw new Error('JWT_SECRET must be set in production');
}

const port = Number(process.env.PORT || process.env.APP_PORT || 3000);
// Render sets RENDER_EXTERNAL_URL itself, so the links in e-mails are right even before APP_URL is set
const appUrl = (process.env.APP_URL || process.env.RENDER_EXTERNAL_URL || `http://localhost:${port}`).replace(/\/+$/, '');

module.exports = {
  env,
  isProduction,
  isTest: env === 'test',
  port,
  appUrl,
  // Secure cookies and upgrade-insecure-requests only when the site is served over HTTPS
  secureCookies: appUrl.startsWith('https://'),

  auth: {
    jwtSecret,
    tokenTtl: process.env.JWT_EXPIRES_IN || '1h',
    sessionHours: Number(process.env.SESSION_HOURS || 8),
    bcryptRounds: Number(process.env.BCRYPT_ROUNDS || 10),
  },

  admin: {
    email: process.env.ADMIN_EMAIL || '',
    password: process.env.ADMIN_PASSWORD || '',
    name: process.env.ADMIN_NAME || 'NexGraduate Admin',
  },

  mail: {
    host: process.env.MAIL_HOST || '',
    port: Number(process.env.MAIL_PORT || 2525),
    user: process.env.MAIL_USER || '',
    pass: process.env.MAIL_PASS || '',
    from: process.env.MAIL_FROM || 'NexGraduate <no-reply@nexgraduate.local>',
    timeoutMs: 5000,
  },

  turnstile: {
    siteKey: process.env.TURNSTILE_SITE_KEY || '',
    secretKey: process.env.TURNSTILE_SECRET_KEY || '',
  },

  telegram: {
    botToken: process.env.TELEGRAM_BOT_TOKEN || '',
    chatId: process.env.TELEGRAM_CHAT_ID || '',
  },

  seedDemo: process.env.SEED_DEMO === 'true',
};
