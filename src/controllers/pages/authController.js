/**
 * AuthController (pages) — sign up, log in, log out, verify e-mail, reset password.
 * The work is done by the account service; this file only turns results into pages.
 */
const accounts = require('../../services/accountService');
const captcha = require('../../services/captchaService');
const { startSession, clearSession } = require('../../middleware/auth');
const { asyncHandler } = require('../../middleware/errors');
const { formErrors, safeNext, seeOther } = require('./helpers');

const NEUTRAL = 'If an account with this e-mail exists, we have sent it a link. Check your inbox and spam folder.';

/* ---------- log in / log out ---------- */

exports.loginForm = (req, res) => {
  if (req.user) return res.redirect('/dashboard');
  return res.render('auth/login', { title: 'Log in', values: {}, errors: {}, next: safeNext(req.query.next, ''), unverified: false });
};

exports.login = asyncHandler(async (req, res) => {
  const next = safeNext(req.body.next, '/dashboard');
  const values = { email: req.body.email || '' };
  try {
    const { user } = await accounts.login(req.body.email, req.body.password);
    startSession(res, user);
    req.flash('success', `Welcome back, ${user.name.split(' ')[0]}.`);
    return seeOther(res, next);
  } catch (err) {
    if (![400, 401, 403].includes(err.status)) throw err;
    const errors = err.status === 400 ? err.fields : { _form: err.status === 401 ? 'Invalid email or password.' : 'Please verify your email first.' };
    return res.status(err.status).render('auth/login', {
      title: 'Log in', values, errors, next, unverified: Boolean(err.unverified),
    });
  }
});

exports.logout = (req, res) => {
  clearSession(res);
  req.flash('info', 'You are logged out.');
  return seeOther(res, '/');
};

/* ---------- sign up ---------- */

exports.registerForm = (req, res) => {
  if (req.user) return res.redirect('/dashboard');
  return res.render('auth/register', { title: 'Join NexGraduate', values: {}, errors: {}, siteKey: captcha.siteKey() });
};

exports.register = asyncHandler(async (req, res) => {
  const values = { ...req.body, password: '' };
  const again = (status, errors) => res.status(status).render('auth/register', {
    title: 'Join NexGraduate', values, errors, siteKey: captcha.siteKey(),
  });

  // fail-closed: no confirmed human, no account
  if (!(await captcha.verify(req.body['cf-turnstile-response'], req.ip))) {
    return again(400, { _form: 'Please confirm you are human.' });
  }

  try {
    const { mailSent } = await accounts.register(req.body);
    req.flash(mailSent ? 'success' : 'info', mailSent
      ? 'Account created. We sent you a link — confirm your e-mail, then log in.'
      : 'Account created, but we could not send the e-mail right now. Use “Send the link again” in a few minutes.');
    return seeOther(res, '/login');
  } catch (err) {
    const errors = formErrors(err);
    if (!errors) throw err;
    return again(err.status, errors);
  }
});

/* ---------- e-mail verification ---------- */

exports.verifyEmail = asyncHandler(async (req, res) => {
  const user = await accounts.verifyEmail(req.query.token);
  if (!user) {
    return res.status(400).render('auth/message', {
      title: 'Link not valid',
      heading: 'This link does not work any more',
      text: 'It was already used, has expired, or was copied incompletely. Ask for a new one below.',
      action: { href: '/resend-verification', label: 'Send the link again' },
    });
  }
  req.flash('success', 'E-mail confirmed. You can log in now.');
  return seeOther(res, '/login');
});

exports.resendForm = (req, res) => {
  res.render('auth/email-form', {
    title: 'Send the link again',
    heading: 'Send the confirmation link again',
    intro: 'Enter the e-mail you signed up with. If the account is waiting for confirmation, a new link is on its way.',
    action: '/resend-verification',
    button: 'Send the link',
    values: {},
    errors: {},
    sent: false,
  });
};

exports.resend = asyncHandler(async (req, res) => {
  await accounts.resendVerification(req.body.email);
  return res.render('auth/message', {
    title: 'Check your inbox', heading: 'Check your inbox', text: NEUTRAL, action: { href: '/login', label: 'Back to log in' },
  });
});

/* ---------- forgot / reset password ---------- */

exports.forgotForm = (req, res) => {
  res.render('auth/email-form', {
    title: 'Forgot password',
    heading: 'Reset your password',
    intro: 'Enter the e-mail of your account. We will send you a link that works once, for 30 minutes.',
    action: '/forgot-password',
    button: 'Send reset link',
    values: {},
    errors: {},
  });
};

exports.forgot = asyncHandler(async (req, res) => {
  await accounts.forgotPassword(req.body.email);
  return res.render('auth/message', {
    title: 'Check your inbox', heading: 'Check your inbox', text: NEUTRAL, action: { href: '/login', label: 'Back to log in' },
  });
});

const invalidResetLink = (res) => res.status(400).render('auth/message', {
  title: 'Link not valid',
  heading: 'This reset link does not work any more',
  text: 'Reset links work once and expire after 30 minutes. Ask for a new one.',
  action: { href: '/forgot-password', label: 'Send a new link' },
});

exports.resetForm = asyncHandler(async (req, res) => {
  const token = typeof req.query.token === 'string' ? req.query.token : '';
  if (!(await accounts.isResetTokenValid(token))) return invalidResetLink(res);
  return res.render('auth/reset', { title: 'Choose a new password', token, errors: {} });
});

exports.reset = asyncHandler(async (req, res) => {
  const token = typeof req.body.token === 'string' ? req.body.token : '';
  try {
    const user = await accounts.resetPassword(token, {
      password: req.body.password,
      passwordConfirm: req.body.passwordConfirm,
    });
    if (!user) return invalidResetLink(res);
    clearSession(res);
    req.flash('success', 'Password changed. Log in with the new one.');
    return seeOther(res, '/login');
  } catch (err) {
    if (err.status !== 400) throw err;
    return res.status(400).render('auth/reset', { title: 'Choose a new password', token, errors: err.fields || { _form: err.message } });
  }
});
