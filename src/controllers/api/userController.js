/**
 * ApiUserController — JSON, for programs.
 * It reads the request, asks the policy and the model, and sends the answer with the right status code.
 */
const { User } = require('../../models');
const accounts = require('../../services/accountService');
const captcha = require('../../services/captchaService');
const policy = require('../../policies');
const { asyncHandler, NotFound, Forbidden, ValidationFailed } = require('../../middleware/errors');

const notFound = (id) => new NotFound(`user ${id} not found`);

/** GET /api/users?q= */
exports.index = asyncHandler(async (req, res) => {
  res.status(200).json(await User.all({ q: req.query.q }));
});

/** GET /api/users/:id — the user with their jobs inside (one answer, two tables) */
exports.show = asyncHandler(async (req, res) => {
  const user = await User.oneWithJobs(req.params.id);
  if (!user) throw notFound(req.params.id);
  res.status(200).json(user);
});

/**
 * POST /api/users — sign-up.
 * A guest always becomes a graduate; a role in the body is ignored.
 * An admin may create an admin by sending "role": "admin".
 */
exports.store = asyncHandler(async (req, res) => {
  const byAdmin = policy.isAdmin(req.user);
  if (!byAdmin && !(await captcha.verify(req.body.captchaToken, req.ip))) {
    throw new ValidationFailed({ captchaToken: 'Please confirm you are human' });
  }
  const role = byAdmin && req.body.role === 'admin' ? 'admin' : 'graduate';
  const { user, mailSent } = await accounts.register(req.body, { role });
  res.status(201).location(`/api/users/${user.id}`).json({ ...user.toJSON(), verificationEmailSent: mailSent });
});

/** PATCH /api/users/:id — changes only the fields sent; own profile or admin */
exports.patch = asyncHandler(async (req, res) => {
  const allowRole = policy.canChangeRole(req.user, req.params.id);
  if (req.body.role !== undefined && !allowRole) throw new Forbidden('you may not change roles');
  const user = await User.update_(req.params.id, req.body, { allowRole });
  if (!user) throw notFound(req.params.id);
  res.status(200).json(user);
});

/** PUT /api/users/:id — replaces the whole profile (name and email required) */
exports.replace = asyncHandler(async (req, res) => {
  const allowRole = policy.canChangeRole(req.user, req.params.id);
  if (req.body.role !== undefined && !allowRole) throw new Forbidden('you may not change roles');
  const user = await User.update_(req.params.id, {
    department: null,
    graduationYear: null,
    isAlumni: false,
    ...req.body,
  }, { allowRole, partial: false });
  if (!user) throw notFound(req.params.id);
  res.status(200).json(user);
});

/** DELETE /api/users/:id — admins only; 204, no body */
exports.destroy = asyncHandler(async (req, res) => {
  if (policy.isSelf(req.user, req.params.id)) throw new Forbidden('you cannot delete your own admin account');
  const removed = await User.delete_(req.params.id);
  if (!removed) throw notFound(req.params.id);
  res.status(204).send();
});
