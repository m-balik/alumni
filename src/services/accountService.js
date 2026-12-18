/**
 * Account service — sign-up, e-mail verification, login and password reset.
 * Both interfaces (API and pages) call these; neither talks to the mail provider itself.
 */
const { User, UserToken, sequelize } = require('../models');
const { Unauthorized, Forbidden, ValidationFailed } = require('../middleware/errors');
const rules = require('../validation/rules');
const mail = require('./mailService');
const emails = require('./emails');
const tokens = require('./tokenService');

const log = (...args) => { if (process.env.NODE_ENV !== 'test') console.log(...args); };

async function sendVerification(user) {
  const raw = await UserToken.issue(user.id, 'verify_email');
  await mail.sendMail(emails.verifyEmail(user, raw));
}

/**
 * Creates the account, then mails the verification link.
 * If the mail fails the account still exists: the user can ask for a new link.
 * @returns {{ user, mailSent: boolean }}
 */
async function register(data, { role = 'graduate', verified = false } = {}) {
  const user = await User.register(data, { role, verified });
  if (verified) return { user, mailSent: false };
  try {
    await sendVerification(user);
    return { user, mailSent: true };
  } catch (err) {
    console.error(`[mail] verification mail to user ${user.id} failed:`, err.message);
    return { user, mailSent: false };
  }
}

/** @returns the user, or null if the link is unknown, used or expired */
async function verifyEmail(rawToken) {
  const row = await UserToken.findValid(rawToken, 'verify_email');
  if (!row) return null;
  return sequelize.transaction(async (transaction) => {
    if (!(await row.consume({ transaction }))) return null;
    return row.user.markVerified({ transaction });
  });
}

/** always quiet: the caller shows the same message whether the e-mail exists or not */
async function resendVerification(email) {
  const user = await User.oneByEmail(email);
  if (!user || user.isVerified) return;
  try {
    await sendVerification(user);
  } catch (err) {
    console.error(`[mail] verification resend for user ${user.id} failed:`, err.message);
  }
}

/** e-mail + password -> { user, token }. One answer for "no such e-mail" and "wrong password". */
async function login(email, password) {
  const fields = rules.login({ email, password });
  if (Object.keys(fields).length) throw new ValidationFailed(fields);
  const user = await User.authenticate(email, password);
  if (!user) throw new Unauthorized('invalid email or password');
  if (!user.isVerified) {
    const err = new Forbidden('Please verify your email first');
    err.unverified = true;
    throw err;
  }
  log(`[auth] user ${user.id} logged in`);
  return { user, token: tokens.sign(user) };
}

/** always quiet, like resendVerification */
async function forgotPassword(email) {
  const user = await User.oneByEmail(email);
  if (!user) return;
  try {
    const raw = await UserToken.issue(user.id, 'reset_password');
    await mail.sendMail(emails.resetPassword(user, raw));
  } catch (err) {
    console.error(`[mail] reset mail for user ${user.id} failed:`, err.message);
  }
}

async function isResetTokenValid(rawToken) {
  return Boolean(await UserToken.findValid(rawToken, 'reset_password'));
}

/** @returns the user, or null if the link is unknown, used or expired */
async function resetPassword(rawToken, data) {
  const fields = rules.newPassword(data);
  if (Object.keys(fields).length) throw new ValidationFailed(fields);
  const row = await UserToken.findValid(rawToken, 'reset_password');
  if (!row) return null;
  const user = await sequelize.transaction(async (transaction) => {
    if (!(await row.consume({ transaction }))) return null;
    await row.user.setPassword(data.password, { transaction });
    // opening the link proves the inbox belongs to them
    await row.user.markVerified({ transaction });
    return row.user;
  });
  if (user) {
    mail.sendMail(emails.passwordChanged(user)).catch((err) => console.error('[mail] password-changed notice failed:', err.message));
  }
  return user;
}

async function sendTestMail(to, admin) {
  return mail.sendMail(emails.testMail(to, admin.name));
}

module.exports = {
  register,
  verifyEmail,
  resendVerification,
  login,
  forgotPassword,
  isResetTokenValid,
  resetPassword,
  sendTestMail,
};
