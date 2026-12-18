/**
 * Route-level validation. The rule lives in src/validation/rules.js;
 * this only runs it before the controller and answers 400 with every broken field:
 *
 *   { "error": "validation failed", "fields": { "title": "title is required" } }
 */
const { ValidationFailed } = require('./errors');

const validate = (rule, options) => (req, res, next) => {
  const fields = rule(req.body || {}, options);
  if (Object.keys(fields).length) return next(new ValidationFailed(fields));
  return next();
};

module.exports = validate;
