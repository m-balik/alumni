/** ApiJobPostingController — job postings, JSON. */
const { User, JobPosting } = require('../../models');
const notify = require('../../services/notifyService');
const policy = require('../../policies');
const { asyncHandler, NotFound, Forbidden } = require('../../middleware/errors');

/** GET /api/jobs?q=&open=true — public */
exports.index = asyncHandler(async (req, res) => {
  res.status(200).json(await JobPosting.all({ q: req.query.q, open: req.query.open === 'true' }));
});

/** GET /api/jobs/:id — public */
exports.show = asyncHandler(async (req, res) => {
  const posting = await JobPosting.oneById(req.params.id);
  if (!posting) throw new NotFound(`job posting ${req.params.id} not found`);
  res.status(200).json(posting);
});

/** GET /api/users/:id/jobs — public */
exports.indexForUser = asyncHandler(async (req, res) => {
  const user = await User.oneById(req.params.id);
  if (!user) throw new NotFound(`user ${req.params.id} not found`);
  res.status(200).json(await JobPosting.allForUser(req.params.id));
});

/** POST /api/users/:id/jobs — yourself, or an admin for anyone (checked by the route) */
exports.storeForUser = asyncHandler(async (req, res) => {
  const owner = await User.oneById(req.params.id);
  if (!owner) throw new NotFound(`user ${req.params.id} not found`);
  const posting = await JobPosting.createForUser(owner.id, req.body);
  notify.jobPosted(posting, owner); // does not wait, cannot fail the request
  res.status(201).location(`/api/jobs/${posting.id}`).json(posting);
});

/** route guard for PATCH / DELETE: 404 if missing, 403 unless owner or admin — runs before validation */
exports.authorizeManage = asyncHandler(async (req, res, next) => {
  const posting = await JobPosting.oneById(req.params.id);
  if (!posting) throw new NotFound(`job posting ${req.params.id} not found`);
  if (!policy.canManageJob(req.user, posting)) throw new Forbidden('only the owner of this posting or an admin may change it');
  req.posting = posting;
  next();
});

/** PATCH /api/jobs/:id — owner or admin */
exports.patch = asyncHandler(async (req, res) => {
  res.status(200).json(await JobPosting.update_(req.posting.id, req.body));
});

/** DELETE /api/jobs/:id — owner or admin; its applications go with it */
exports.destroy = asyncHandler(async (req, res) => {
  await JobPosting.delete_(req.posting.id);
  res.status(204).send();
});
