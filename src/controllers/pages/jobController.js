/** JobController (pages) — browse, apply, manage postings and their applicants. */
const { JobPosting, Application } = require('../../models');
const policy = require('../../policies');
const { asyncHandler, Forbidden } = require('../../middleware/errors');
const { formErrors, seeOther } = require('./helpers');

/** GET /jobs?q=&open=1 — public */
exports.index = asyncHandler(async (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.slice(0, 80) : '';
  const openOnly = req.query.open === '1';
  const jobs = await JobPosting.all({ q, open: openOnly });
  res.render('jobs/index', { title: 'Open roles', jobs, q, openOnly });
});

/** GET /jobs/:id — public; the owner and admins also see the applicants */
exports.show = asyncHandler(async (req, res, next) => {
  const job = await JobPosting.oneById(req.params.id);
  if (!job) return next();
  const me = req.user;
  const canReview = policy.canReviewApplicants(me, job);
  const [applicants, mine] = await Promise.all([
    canReview ? Application.applicantsOf(job.id) : [],
    me ? Application.findOne_(job.id, me.id) : null,
  ]);
  res.render('jobs/show', {
    title: job.title,
    job,
    applicants,
    myApplication: mine,
    canReview,
    canManage: policy.canManageJob(me, job),
    canApply: policy.canApply(me, job) && !mine,
    statuses: Application.STATUSES,
  });
});

async function managed(req) {
  const job = await JobPosting.oneById(req.params.id);
  if (!job) return null;
  if (!policy.canManageJob(req.user, job)) throw new Forbidden('Only the person who posted this role, or an admin, can change it.');
  return job;
}

/** GET /jobs/:id/edit */
exports.editForm = asyncHandler(async (req, res, next) => {
  const job = await managed(req);
  if (!job) return next();
  res.render('jobs/form', { title: `Edit ${job.title}`, job, values: job.toJSON(), errors: {} });
});

/** PATCH /jobs/:id */
exports.update = asyncHandler(async (req, res, next) => {
  const job = await managed(req);
  if (!job) return next();
  try {
    await JobPosting.update_(job.id, { ...req.body, isOpen: req.body.isOpen === 'true' });
    req.flash('success', 'Posting saved.');
    return seeOther(res, `/jobs/${job.id}`);
  } catch (err) {
    const errors = formErrors(err);
    if (!errors) throw err;
    return res.status(err.status).render('jobs/form', { title: `Edit ${job.title}`, job, values: req.body, errors });
  }
});

/** DELETE /jobs/:id */
exports.destroy = asyncHandler(async (req, res, next) => {
  const job = await managed(req);
  if (!job) return next();
  await JobPosting.delete_(job.id);
  req.flash('success', 'Posting deleted.');
  return seeOther(res, '/dashboard');
});

/** POST /jobs/:id/apply — a graduate applies as themselves */
exports.apply = asyncHandler(async (req, res, next) => {
  const job = await JobPosting.oneById(req.params.id);
  if (!job) return next();
  if (!policy.canApply(req.user, job)) throw new Forbidden('Only graduates can apply, and not to their own or a closed posting.');
  try {
    await Application.apply(job.id, req.user.id);
    req.flash('success', `You applied to ${job.title} at ${job.company}.`);
  } catch (err) {
    if (err.status !== 409) throw err;
    req.flash('info', 'You have already applied to this posting.');
  }
  return seeOther(res, `/jobs/${job.id}`);
});

/** DELETE /jobs/:id/applications/:userId — withdraw (yourself) or remove (admin) */
exports.withdraw = asyncHandler(async (req, res) => {
  if (!policy.canWithdraw(req.user, req.params.userId)) throw new Forbidden('You can only withdraw your own application.');
  const removed = await Application.withdraw(req.params.id, req.params.userId);
  req.flash(removed ? 'success' : 'info', removed ? 'Application withdrawn.' : 'There was no application to withdraw.');
  return seeOther(res, `/jobs/${req.params.id}`);
});

/** PATCH /jobs/:id/applications/:userId — the poster moves an applicant along */
exports.setStatus = asyncHandler(async (req, res, next) => {
  const job = await JobPosting.oneById(req.params.id);
  if (!job) return next();
  if (!policy.canReviewApplicants(req.user, job)) throw new Forbidden('Only the person who posted this role can update applicants.');
  try {
    const row = await Application.setStatus(job.id, req.params.userId, req.body);
    req.flash(row ? 'success' : 'error', row ? 'Status updated.' : 'That application no longer exists.');
  } catch (err) {
    if (err.status !== 400) throw err;
    req.flash('error', Object.values(err.fields || {}).join(' ') || err.message);
  }
  return seeOther(res, `/jobs/${job.id}#applicants`);
});
