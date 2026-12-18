/**
 * One-time messages after a redirect ("Posting published.").
 * Kept in a short-lived cookie instead of the URL, so a reload or a shared link does not repeat it.
 */
const settings = require('../config/settings');

const COOKIE = 'nexgraduate_flash';
const TYPES = new Set(['success', 'error', 'info']);

function flash(req, res, next) {
  const raw = req.cookies ? req.cookies[COOKIE] : null;
  res.locals.flash = null;
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.message === 'string') {
        res.locals.flash = { type: TYPES.has(parsed.type) ? parsed.type : 'info', message: parsed.message.slice(0, 300) };
      }
    } catch {
      // a broken cookie is simply dropped
    }
    res.clearCookie(COOKIE, { path: '/' });
  }

  req.flash = (type, message) => {
    res.cookie(COOKIE, JSON.stringify({ type, message }), {
      httpOnly: true,
      sameSite: 'lax',
      secure: settings.secureCookies,
      maxAge: 60 * 1000,
      path: '/',
    });
  };
  next();
}

module.exports = flash;
