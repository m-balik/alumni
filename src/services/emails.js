/**
 * The words of every mail NexGraduate sends. Plain text first, a light HTML twin second.
 * Voice: short, direct, no exclamation marks (brand.md).
 */
const settings = require('../config/settings');

const escape = (s) => String(s)
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

function layout(heading, paragraphs, action) {
  const body = paragraphs.map((p) => `<p style="margin:0 0 16px;line-height:1.55">${escape(p)}</p>`).join('');
  const button = action
    ? `<p style="margin:24px 0"><a href="${escape(action.url)}" style="background:#0f3d3e;color:#ffffff;padding:12px 20px;border-radius:6px;text-decoration:none;font-weight:600">${escape(action.label)}</a></p>
       <p style="margin:0 0 16px;font-size:13px;color:#555">If the button does not work, paste this address into your browser:<br>${escape(action.url)}</p>`
    : '';
  return `<!doctype html><html><body style="margin:0;background:#f6f4ef;font-family:Arial,Helvetica,sans-serif;color:#1b1b1b">
  <div style="max-width:560px;margin:0 auto;padding:32px 24px">
    <p style="font-weight:700;letter-spacing:.08em;margin:0 0 24px">NEXGRADUATE</p>
    <h1 style="font-size:22px;margin:0 0 16px">${escape(heading)}</h1>
    ${body}${button}
    <p style="margin:32px 0 0;font-size:12px;color:#777">NexGraduate — the alumni network of Istanbul University MIS.</p>
  </div></body></html>`;
}

function verifyEmail(user, token) {
  const url = `${settings.appUrl}/verify-email?token=${encodeURIComponent(token)}`;
  return {
    to: user.email,
    subject: 'Confirm your e-mail for NexGraduate',
    text: `Hello ${user.name},\n\nWelcome to NexGraduate. Confirm your e-mail address to sign in:\n${url}\n\nThe link works once and expires in 24 hours. If you did not sign up, ignore this mail.\n\nNexGraduate`,
    html: layout(`Welcome, ${user.name}`, [
      'Your NexGraduate account is ready. Confirm your e-mail address to sign in.',
      'The link works once and expires in 24 hours. If you did not sign up, ignore this mail.',
    ], { url, label: 'Confirm e-mail' }),
  };
}

function resetPassword(user, token) {
  const url = `${settings.appUrl}/reset-password?token=${encodeURIComponent(token)}`;
  return {
    to: user.email,
    subject: 'Reset your NexGraduate password',
    text: `Hello ${user.name},\n\nSomeone asked to reset the password of this account. Choose a new one here:\n${url}\n\nThe link works once and expires in 30 minutes. If it was not you, ignore this mail; your password stays the same.\n\nNexGraduate`,
    html: layout('Reset your password', [
      'Someone asked to reset the password of this account.',
      'The link works once and expires in 30 minutes. If it was not you, ignore this mail; your password stays the same.',
    ], { url, label: 'Choose a new password' }),
  };
}

function passwordChanged(user) {
  return {
    to: user.email,
    subject: 'Your NexGraduate password was changed',
    text: `Hello ${user.name},\n\nThe password of your NexGraduate account was just changed. If this was not you, reset it again at ${settings.appUrl}/forgot-password and tell an administrator.\n\nNexGraduate`,
    html: layout('Your password was changed', [
      'The password of your NexGraduate account was just changed.',
      'If this was not you, reset it again and tell an administrator.',
    ], { url: `${settings.appUrl}/forgot-password`, label: 'Reset again' }),
  };
}

function testMail(to, adminName) {
  const when = new Date().toISOString();
  return {
    to,
    subject: 'NexGraduate test e-mail',
    text: `This is a test e-mail sent by ${adminName} from the NexGraduate admin panel at ${when}.\nIf you can read it, the mail service works.`,
    html: layout('The mail service works', [
      `This is a test e-mail sent by ${adminName} from the NexGraduate admin panel.`,
      `Sent at ${when}.`,
    ]),
  };
}

module.exports = { verifyEmail, resetPassword, passwordChanged, testMail };
