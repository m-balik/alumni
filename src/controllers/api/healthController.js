/**
 * GET /api/health — is every moving part answering?
 * 503 only when the database is down: without it nothing works (CI and Render read this).
 * A configured mail server that does not answer makes the status "degraded" but keeps 200,
 * so a provider outage never takes the whole site offline.
 */
const { sequelize } = require('../../models');
const mail = require('../../services/mailService');
const captcha = require('../../services/captchaService');
const notify = require('../../services/notifyService');
const settings = require('../../config/settings');

async function database() {
  try {
    await Promise.race([
      sequelize.authenticate(),
      new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 5000)),
    ]);
    return { ok: true, detail: 'up' };
  } catch {
    return { ok: false, detail: 'down' };
  }
}

exports.health = async (req, res) => {
  const [db, smtp] = await Promise.all([database(), mail.verify()]);

  const checks = {
    database: db.detail,
    mail: smtp.detail,
    captcha: captcha.isEnabled() ? 'configured' : 'off',
    telegram: notify.isConfigured() ? 'configured' : 'off',
  };

  const degraded = mail.isConfigured() && !smtp.ok;

  res.status(db.ok ? 200 : 503).json({
    status: !db.ok ? 'down' : degraded ? 'degraded' : 'ok',
    checks,
    environment: settings.env,
    uptime: Number(process.uptime().toFixed(2)),
    timestamp: new Date().toISOString(),
  });
};
