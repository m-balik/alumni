/**
 * ApiApplicationController — the many-to-many between users and postings.
 * The applicant is always the logged-in user (from the token), never a userId in the body.
 */
const { User, JobPosting, Application } = require('../../models');
const policy = require('../../policies');
const { asyncHandler, NotFound, Forbidden, Conflict } = require('../../middleware/errors');

async function posting(id) {
  const job = await JobPosting.oneById(id);
  if (!job) throw new NotFound(`job posting ${id} not found`);
  return job;
}

/** GET /api/jobs/:id/applications — the owner of the posting or an admin */
exports.applicants = asyncHandler(async (req, res) => {
  const job = await posting(req.params.id);
  if (!policy.canReviewApplicants(req.user, job)) throw new Forbidden('only the owner of this posting or an admin may see its applicants');
  res.status(200).json(await Application.applicantsOf(job.id));
});

/** POST /api/jobs/:id/applications — a graduate applies as themselves */
exports.apply = asyncHandler(async (req, res) => {
  const job = await posting(req.params.id);
  if (req.user.role !== 'graduate') throw new Forbidden('only graduates may apply');
  if (job.user_id === req.user.id) throw new Forbidden('you cannot apply to your own posting');
  if (!job.is_open) throw new Conflict('this posting is closed');
  const application = await Application.apply(job.id, req.user.id);
  res.status(201).json(application);
});

/** route guard: the owner of the posting or an admin — runs before validation */
exports.authorizeReview = asyncHandler(async (req, res, next) => {
  const job = await posting(req.params.id);
  if (!policy.canReviewApplicants(req.user, job)) throw new Forbidden('only the owner of this posting or an admin may change the status');
  req.posting = job;
  next();
});

/** PATCH /api/jobs/:id/applications/:userId { status } — the owner of the posting or an admin */
exports.setStatus = asyncHandler(async (req, res) => {
  const row = await Application.setStatus(req.posting.id, req.params.userId, req.body);
  if (!row) throw new NotFound('no such application');
  res.status(200).json(row);
});

/** DELETE /api/jobs/:id/applications/:userId — the applicant or an admin */
exports.withdraw = asyncHandler(async (req, res) => {
  if (!policy.canWithdraw(req.user, req.params.userId)) throw new Forbidden('you may only withdraw your own application');
  const removed = await Application.withdraw(req.params.id, req.params.userId);
  if (!removed) throw new NotFound('no such application');
  res.status(204).send();
});

/** GET /api/users/:id/applications — yourself or an admin */
exports.byUser = asyncHandler(async (req, res) => {
  const user = await User.oneById(req.params.id);
  if (!user) throw new NotFound(`user ${req.params.id} not found`);
  res.status(200).json(await Application.applicationsOf(user.id));
});
