/**
 * Token service — the "token" in: client sends e-mail + password, server answers with a token,
 * client sends the token with every next request.
 *
 * A JWT signed with JWT_SECRET; `sub` is the user id. Nothing secret is inside.
 * `pv` is a short fingerprint of the current password hash: when the password changes,
 * every token issued before stops working (all devices are logged out).
 */
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const settings = require('../config/settings');

function passwordVersion(user) {
  return crypto.createHmac('sha256', settings.auth.jwtSecret)
    .update(String(user.password_hash || ''))
    .digest('base64url')
    .slice(0, 12);
}

function sign(user, { expiresIn = settings.auth.tokenTtl } = {}) {
  return jwt.sign({ role: user.role, pv: passwordVersion(user) }, settings.auth.jwtSecret, {
    subject: String(user.id),
    expiresIn,
    algorithm: 'HS256',
  });
}

/** the claims inside a valid token, or null (bad signature, expired, garbage) */
function verify(token) {
  if (!token || typeof token !== 'string') return null;
  try {
    const payload = jwt.verify(token, settings.auth.jwtSecret, { algorithms: ['HS256'] });
    const id = Number(payload.sub);
    return Number.isInteger(id) ? { userId: id, issuedAt: payload.iat, pv: payload.pv } : null;
  } catch {
    return null;
  }
}

/** true when the token was issued for the user's current password */
function matchesPassword(claims, user) {
  return Boolean(claims && user && claims.pv === passwordVersion(user));
}

module.exports = { sign, verify, matchesPassword };
