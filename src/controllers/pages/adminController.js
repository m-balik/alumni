/** AdminController (pages) — the admin panel: numbers, people, roles, services. */
const { User, JobPosting, Application, Announcement } = require('../../models');
const accounts = require('../../services/accountService');
const mail = require('../../services/mailService');
const captcha = require('../../services/captchaService');
const notify = require('../../services/notifyService');
const rules = require('../../validation/rules');
const policy = require('../../policies');
const { asyncHandler, Forbidden } = require('../../middleware/errors');
const { seeOther } = require('./helpers');

async function panel(req) {
  const [counts, jobs, openJobs, applications, announcements, users, smtp] = await Promise.all([
    User.count_(),
    JobPosting.count(),
    JobPosting.count({ where: { is_open: true } }),
    Application.count(),
    Announcement.count(),
    User.all({ q: req.query.q }),
    mail.verify(),
  ]);
  return {
    title: 'Admin',
    stats: { ...counts, jobs, openJobs, applications, announcements },
    users,
    q: typeof req.query.q === 'string' ? req.query.q : '',
    services: [
      { name: 'Mail (SMTP)', state: smtp.detail, ok: smtp.ok },
      { name: 'Captcha (Turnstile)', state: captcha.isEnabled() ? 'configured' : 'off', ok: captcha.isEnabled() },
      { name: 'Notifications (Telegram)', state: notify.isConfigured() ? 'configured' : 'off', ok: notify.isConfigured() },
    ],
    testMail: { to: req.user.email, error: null },
  };
}

/** GET /admin */
exports.index = asyncHandler(async (req, res) => {
  res.render('admin/index', await panel(req));
});

/** POST /admin/test-email — "Send a test email" */
exports.testEmail = asyncHandler(async (req, res) => {
  const to = (req.body.to || req.user.email || '').trim();
  const fields = rules.emailOnly({ email: to });
  if (Object.keys(fields).length) {
    const data = await panel(req);
    data.testMail = { to, error: fields.email };
    return res.status(400).render('admin/index', data);
  }
  try {
    await accounts.sendTestMail(to, req.user);
    req.flash('success', `Test e-mail sent to ${to}. Check the inbox (or the Mailtrap sandbox).`);
  } catch (err) {
    console.error('[mail] test e-mail failed:', err.message);
    req.flash('error', 'The mail provider did not accept the message. Check the MAIL_* settings.');
  }
  return seeOther(res, '/admin');
});

/** PATCH /admin/users/:id/role */
exports.setRole = asyncHandler(async (req, res, next) => {
  if (!policy.canChangeRole(req.user, req.params.id)) throw new Forbidden('You cannot change your own role.');
  const role = rules.ROLES.includes(req.body.role) ? req.body.role : null;
  if (!role) {
    req.flash('error', 'Unknown role.');
    return seeOther(res, '/admin');
  }
  const user = await User.update_(req.params.id, { role }, { allowRole: true });
  if (!user) return next();
  req.flash('success', `${user.name} is now ${role === 'admin' ? 'an admin' : 'a graduate'}.`);
  return seeOther(res, '/admin#members');
});
