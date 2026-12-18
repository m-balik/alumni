/**
 * Auth middleware — who is asking?
 *
 *   API:   Authorization: Bearer <token>          (programs, Postman)
 *   Pages: the same token in an HttpOnly cookie   (browsers)
 *
 * The acting user is always loaded from the database by the id inside the verified token,
 * never taken from the body. A deleted user or a changed role takes effect immediately.
 */
const { User } = require('../models');
const tokens = require('../services/tokenService');
const settings = require('../config/settings');
const { Unauthorized, Forbidden } = require('./errors');

const COOKIE = 'nexgraduate_session';

async function userFromToken(token) {
  const claims = tokens.verify(token);
  if (!claims) return null;
  const user = await User.oneById(claims.userId);
  return tokens.matchesPassword(claims, user) ? user : null;
}

function bearer(req) {
  const header = req.get('authorization') || '';
  const [scheme, value] = header.split(' ');
  return scheme && scheme.toLowerCase() === 'bearer' && value ? value.trim() : null;
}

/** API: sets req.user when a valid Bearer token is sent; never refuses by itself */
async function identifyApi(req, res, next) {
  try {
    const token = bearer(req);
    req.user = token ? await userFromToken(token) : null;
    req.authFailed = Boolean(token && !req.user);
    next();
  } catch (err) {
    next(err);
  }
}

/** Pages: sets req.user (and res.locals.currentUser for the views) from the session cookie */
async function identifyPage(req, res, next) {
  try {
    const token = req.cookies ? req.cookies[COOKIE] : null;
    req.user = token ? await userFromToken(token) : null;
    if (token && !req.user) clearSession(res);
    res.locals.currentUser = req.user;
    next();
  } catch (err) {
    next(err);
  }
}

/** 401 — "I do not know who you are" */
function requireUser(req, res, next) {
  if (!req.user) {
    return next(new Unauthorized(req.authFailed ? 'invalid or expired token' : 'authentication required'));
  }
  return next();
}

/** 403 — "I know who you are, and the answer is no" */
const requireRole = (...roles) => (req, res, next) => {
  if (!req.user) return next(new Unauthorized());
  if (!roles.includes(req.user.role)) return next(new Forbidden(`only ${roles.join(' or ')} may do this`));
  return next();
};

/** sign-up is for guests (and admins creating accounts), not for a logged-in graduate */
function guestOrAdmin(req, res, next) {
  if (req.user && req.user.role !== 'admin') return next(new Forbidden('you already have an account'));
  return next();
}

function startSession(res, user) {
  res.cookie(COOKIE, tokens.sign(user, { expiresIn: `${settings.auth.sessionHours}h` }), {
    httpOnly: true,
    sameSite: 'lax',
    secure: settings.secureCookies,
    maxAge: settings.auth.sessionHours * 60 * 60 * 1000,
    path: '/',
  });
}

function clearSession(res) {
  res.clearCookie(COOKIE, { httpOnly: true, sameSite: 'lax', secure: settings.secureCookies, path: '/' });
}

module.exports = {
  identifyApi,
  identifyPage,
  requireUser,
  requireRole,
  guestOrAdmin,
  startSession,
  clearSession,
  COOKIE,
};
