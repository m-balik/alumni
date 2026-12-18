/**
 * Route-level ownership checks: "own" means the :id in the path is the logged-in user.
 * Runs after requireUser (401) and before validate (400): 401 -> 403 -> 400 -> controller.
 */
const { Forbidden } = require('./errors');
const policy = require('../policies');

const selfOrAdmin = (param = 'id', message = 'you may only do this for your own account') => (req, res, next) => {
  if (!policy.canEditUser(req.user, req.params[param])) return next(new Forbidden(message));
  return next();
};

module.exports = { selfOrAdmin };
