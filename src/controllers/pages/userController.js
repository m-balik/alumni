/**
 * UserController (pages) — HTML, for people.
 * Same models and rules as the API controller; on a refusal the form comes back
 * with the input kept and every error next to its field. On success: redirect after POST.
 */
const { User, JobPosting, Application } = require('../../models');
const accounts = require('../../services/accountService');
const notify = require('../../services/notifyService');
const policy = require('../../policies');
const { asyncHandler, Forbidden } = require('../../middleware/errors');
const { formErrors, seeOther } = require('./helpers');

/** GET /users?q= — the member directory */
exports.index = asyncHandler(async (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.slice(0, 80) : '';
  const users = await User.all({ q });
  res.render('users/index', { title: 'Members', users, q });
});

/** GET /users/new — admins add a member; they get the confirmation mail */
exports.createForm = (req, res) => {
  res.render('users/form', { title: 'Add member', user: null, values: {}, errors: {}, isNew: true });
};

/** POST /users */
exports.store = asyncHandler(async (req, res) => {
  try {
    const role = req.body.role === 'admin' ? 'admin' : 'graduate';
    const { user, mailSent } = await accounts.register(req.body, { role });
    req.flash('success', mailSent
      ? `${user.name} was added. A confirmation link went to ${user.email}.`
      : `${user.name} was added, but the confirmation e-mail could not be sent.`);
    return seeOther(res, `/users/${user.id}`);
  } catch (err) {
    const errors = formErrors(err);
    if (!errors) throw err;
    return res.status(err.status).render('users/form', {
      title: 'Add member', user: null, values: { ...req.body, password: '' }, errors, isNew: true,
    });
  }
});

/** GET /users/:id — one member with their postings */
exports.show = asyncHandler(async (req, res, next) => {
  const user = await User.oneWithJobs(req.params.id);
  if (!user) return next();
  const canSeeApplications = policy.canEditUser(req.user, user.id);
  const applications = canSeeApplications ? await Application.applicationsOf(user.id) : [];
  res.render('users/show', {
    title: user.name,
    user,
    jobs: user.jobs || [],
    applications,
    canEdit: policy.canEditUser(req.user, user.id),
    canPost: policy.canPostJobFor(req.user, user.id),
    canDelete: policy.canDeleteUser(req.user) && !policy.isSelf(req.user, user.id),
    canSeeApplications,
    jobValues: {},
    jobErrors: {},
  });
});

async function editable(req) {
  const user = await User.oneById(req.params.id);
  if (!user) return null;
  if (!policy.canEditUser(req.user, user.id)) throw new Forbidden('You can only edit your own profile.');
  return user;
}

/** GET /users/:id/edit */
exports.editForm = asyncHandler(async (req, res, next) => {
  const user = await editable(req);
  if (!user) return next();
  res.render('users/form', {
    title: `Edit ${user.name}`, user, values: user.toJSON(), errors: {}, isNew: false,
    canChangeRole: policy.canChangeRole(req.user, user.id),
  });
});

/** PATCH /users/:id (forms send it with ?_method=PATCH) */
exports.update = asyncHandler(async (req, res, next) => {
  const user = await editable(req);
  if (!user) return next();
  const allowRole = policy.canChangeRole(req.user, user.id);
  const data = { ...req.body, isAlumni: req.body.isAlumni === 'true' };
  if (!allowRole) delete data.role;
  try {
    await User.update_(user.id, data, { allowRole });
    req.flash('success', 'Profile saved.');
    return seeOther(res, `/users/${user.id}`);
  } catch (err) {
    const errors = formErrors(err);
    if (!errors) throw err;
    return res.status(err.status).render('users/form', {
      title: `Edit ${user.name}`, user, values: { ...user.toJSON(), ...req.body }, errors, isNew: false, canChangeRole: allowRole,
    });
  }
});

/** DELETE /users/:id — admins only (checked by the route) */
exports.destroy = asyncHandler(async (req, res, next) => {
  if (policy.isSelf(req.user, req.params.id)) throw new Forbidden('You cannot delete your own admin account.');
  try {
    const removed = await User.delete_(req.params.id);
    if (!removed) return next();
  } catch (err) {
    if (err.status !== 409) throw err;
    req.flash('error', err.message);
    return seeOther(res, `/users/${req.params.id}`);
  }
  req.flash('success', 'Member removed.');
  return seeOther(res, '/users');
});

/** POST /users/:id/jobs — post a role from the profile page */
exports.storeJob = asyncHandler(async (req, res, next) => {
  const user = await User.oneWithJobs(req.params.id);
  if (!user) return next();
  if (!policy.canPostJobFor(req.user, user.id)) throw new Forbidden('You can only post roles as yourself.');
  try {
    const job = await JobPosting.createForUser(user.id, req.body);
    notify.jobPosted(job, user);
    req.flash('success', 'Role published.');
    return seeOther(res, `/jobs/${job.id}`);
  } catch (err) {
    const errors = formErrors(err);
    if (!errors) throw err;
    const canSeeApplications = policy.canEditUser(req.user, user.id);
    return res.status(err.status).render('users/show', {
      title: user.name,
      user,
      jobs: user.jobs || [],
      applications: canSeeApplications ? await Application.applicationsOf(user.id) : [],
      canEdit: policy.canEditUser(req.user, user.id),
      canPost: true,
      canDelete: policy.canDeleteUser(req.user) && !policy.isSelf(req.user, user.id),
      canSeeApplications,
      jobValues: req.body,
      jobErrors: errors,
    });
  }
});
