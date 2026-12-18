/**
 * CSRF protection for the HTML forms (double-submit token).
 *
 * Every page visit gets a random token in an HttpOnly cookie; every form repeats it
 * in a hidden `_csrf` field. A POST/PATCH/DELETE from another site cannot read the cookie,
 * so it cannot send the matching field and is refused with 403.
 * The JSON API does not use cookies for auth (Bearer only), so it does not need this.
 */
const crypto = require('crypto');
const settings = require('../config/settings');
const { Forbidden } = require('./errors');

const COOKIE = 'nexgraduate_csrf';
const SAFE = new Set(['GET', 'HEAD', 'OPTIONS']);

function same(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

function csrf(req, res, next) {
  let token = req.cookies ? req.cookies[COOKIE] : null;
  if (!token || !/^[A-Za-z0-9_-]{32,64}$/.test(token)) {
    token = crypto.randomBytes(24).toString('base64url');
    res.cookie(COOKIE, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: settings.secureCookies,
      path: '/',
    });
    req.cookies = { ...(req.cookies || {}), [COOKIE]: token };
  }
  res.locals.csrfToken = token;

  // method-override has already turned POST ?_method=DELETE into DELETE — still not safe
  if (SAFE.has(req.method)) return next();

  const sent = (req.body && req.body._csrf) || req.get('x-csrf-token');
  if (!sent || !same(sent, token)) {
    return next(new Forbidden('This form has expired. Go back, reload the page and try again.'));
  }
  return next();
}

module.exports = csrf;
