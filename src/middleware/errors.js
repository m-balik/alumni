/**
 * The model refuses, the guardians turn the refusal into a status code.
 *
 * The two guardians at the very end of the pipeline:
 *   notFound      — no route matched           -> 404 with a reason
 *   errorHandler  — something threw or next(err) -> 4xx with the reason, 5xx without it
 *
 * The answer depends on the path: /api/* gets JSON, every other path a page.
 */

class HttpError extends Error {
  constructor(status, message, fields) {
    super(message);
    this.status = status;
    this.name = this.constructor.name;
    if (fields) this.fields = fields;
  }
}

/** 400 — `fields` is a map { field: 'what is wrong' } */
class ValidationFailed extends HttpError {
  constructor(fieldsOrMessage = 'validation failed') {
    if (typeof fieldsOrMessage === 'object') super(400, 'validation failed', fieldsOrMessage);
    else super(400, fieldsOrMessage);
  }
}

class Unauthorized extends HttpError {
  constructor(message = 'authentication required') { super(401, message); }
}

class Forbidden extends HttpError {
  constructor(message = 'you are not allowed to do this') { super(403, message); }
}

class NotFound extends HttpError {
  constructor(message = 'not found') { super(404, message); }
}

class Conflict extends HttpError {
  constructor(message = 'conflict') { super(409, message); }
}

/** wraps an async controller so a rejected promise reaches the error guardian */
const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

const isApi = (req) => req.originalUrl === '/api' || req.originalUrl.startsWith('/api/');

/* ---------- 404 guardian ---------- */
function notFound(req, res) {
  const reason = `no route for ${req.method} ${req.originalUrl.split('?')[0]}`;
  if (isApi(req)) {
    return res.status(404).json({ error: 'not found', reason });
  }
  return res.status(404).render('errors/404', { title: 'Page not found', path: req.path });
}

/* ---------- 5xx guardian (and every 4xx thrown on the way) ---------- */
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  let status = Number(err.status || err.statusCode) || 500;

  // body-parser: the JSON in the body could not be read
  if (err.type === 'entity.parse.failed') {
    err = new ValidationFailed('the request body is not valid JSON');
    status = 400;
  } else if (err.type === 'entity.too.large') {
    err = new HttpError(413, 'the request body is too large');
    status = 413;
  }

  if (status >= 500) {
    // the full story goes to the terminal and to logs/error.log (see logger.js) — never to the client
    res.locals.error = err;
    if (process.env.NODE_ENV !== 'test') console.error(`[${status}] ${req.method} ${req.originalUrl}\n`, err.stack || err);
  }

  if (res.headersSent) return undefined;

  const message = status >= 500 ? 'internal error' : err.message;

  if (isApi(req)) {
    const body = { error: message };
    if (err.fields && status < 500) body.fields = err.fields;
    return res.status(status).json(body);
  }

  if (status === 401) {
    return res.redirect(303, `/login?next=${encodeURIComponent(req.originalUrl)}`);
  }

  if (status === 404) {
    return res.status(404).render('errors/404', { title: 'Page not found', path: req.path });
  }

  return res.status(status).render('errors/error', {
    title: status >= 500 ? 'Something broke' : 'Request refused',
    status,
    message: status >= 500 ? 'Something went wrong on our side. The team has been told; please try again in a minute.' : message,
  });
}

/** some drivers do not classify the error; fall back to reading it */
const isForeignKeyError = (err) =>
  err && (err.name === 'SequelizeForeignKeyConstraintError' || /foreign key/i.test(err.message || ''));

const isUniqueError = (err) =>
  err && (err.name === 'SequelizeUniqueConstraintError' || /unique|duplicate key/i.test(err.message || ''));

module.exports = {
  HttpError,
  ValidationFailed,
  Unauthorized,
  Forbidden,
  NotFound,
  Conflict,
  asyncHandler,
  notFound,
  errorHandler,
  isApi,
  isForeignKeyError,
  isUniqueError,
};
