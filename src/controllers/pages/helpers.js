/** Small helpers shared by the page controllers. */

/** a refusal the form can show next to its inputs: 400 (fields) or 409 (duplicate e-mail) */
function formErrors(err) {
  if (err.status === 400) return err.fields || { _form: err.message };
  if (err.status === 409) return /email/i.test(err.message) ? { email: err.message } : { _form: err.message };
  return null;
}

/** only local paths, so ?next= cannot send someone to another site */
function safeNext(value, fallback = '/dashboard') {
  if (typeof value !== 'string') return fallback;
  if (!value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return fallback;
  return value;
}

/** redirect after POST: 303 tells the browser to come back with GET */
function seeOther(res, url) {
  return res.redirect(303, url);
}

module.exports = { formErrors, safeNext, seeOther };
