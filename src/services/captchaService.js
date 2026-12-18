/**
 * Captcha service — Cloudflare Turnstile on the sign-up and forgot-password forms.
 *
 * Fail-closed: when Turnstile is switched on and the check fails or times out,
 * the form is refused. When both keys are empty (local development) it is switched off.
 */
const settings = require('../config/settings');

const VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

let override = null; // tests: async (token) => boolean

function isEnabled() {
  return Boolean(override || (settings.turnstile.siteKey && settings.turnstile.secretKey));
}

function siteKey() {
  return isEnabled() ? settings.turnstile.siteKey : '';
}

/** true when the visitor passed the challenge */
async function verify(token, remoteIp) {
  if (override) return override(token, remoteIp);
  if (!isEnabled()) return true;
  if (!token || typeof token !== 'string') return false;

  const form = new URLSearchParams({ secret: settings.turnstile.secretKey, response: token });
  if (remoteIp) form.append('remoteip', remoteIp);

  try {
    const res = await fetch(VERIFY_URL, {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return false;
    const data = await res.json();
    return data.success === true;
  } catch (err) {
    console.error('[captcha] Turnstile check failed:', err.message);
    return false;
  }
}

function useVerifier(fn) {
  override = fn;
}

module.exports = { verify, isEnabled, siteKey, useVerifier };
