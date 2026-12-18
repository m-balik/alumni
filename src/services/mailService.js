/**
 * Mail service — the only file that knows nodemailer exists.
 *
 *   controller -> service (this file) -> provider (SMTP: Mailtrap, Mailpit, any SMTP server)
 *
 * Changing provider means changing MAIL_* in the environment, not the code.
 * Every network call has a 5 s limit, so a slow provider cannot hang a request.
 */
const nodemailer = require('nodemailer');
const settings = require('../config/settings');

let transport = null;
let override = null; // tests put a fake transport here
let lastCheck = { at: 0, result: null };

function isConfigured() {
  return Boolean(override || settings.mail.host);
}

function transporter() {
  if (override) return override;
  if (!settings.mail.host) return null;
  if (!transport) {
    const { host, port, user, pass, timeoutMs } = settings.mail;
    transport = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: user ? { user, pass } : undefined,
      connectionTimeout: timeoutMs,
      greetingTimeout: timeoutMs,
      socketTimeout: timeoutMs,
    });
  }
  return transport;
}

/**
 * @param {{to: string, subject: string, text: string, html?: string}} message
 * @returns the provider's answer (messageId ...). Throws if the mail could not be handed over.
 */
async function sendMail({ to, subject, text, html }) {
  const t = transporter();
  if (!t) throw new Error('mail is not configured (MAIL_HOST is empty)');
  return t.sendMail({ from: settings.mail.from, to, subject, text, html });
}

/** for /api/health: can we talk to the SMTP server? cached for 60 s */
async function verify() {
  if (!isConfigured()) return { ok: false, detail: 'not configured' };
  if (Date.now() - lastCheck.at < 60000 && lastCheck.result) return lastCheck.result;
  let result;
  try {
    const t = transporter();
    if (typeof t.verify === 'function') await t.verify();
    result = { ok: true, detail: 'reachable' };
  } catch (err) {
    result = { ok: false, detail: 'unreachable' };
    if (!settings.isTest) console.error('[mail] SMTP check failed:', err.message);
  }
  lastCheck = { at: Date.now(), result };
  return result;
}

/** tests only: replace the SMTP transport by an object with sendMail() (and optionally verify()) */
function useTransport(fake) {
  override = fake;
  lastCheck = { at: 0, result: null };
}

module.exports = { sendMail, verify, isConfigured, useTransport };
