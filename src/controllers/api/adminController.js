/** ApiAdminController — admin-only tools. */
const accounts = require('../../services/accountService');
const rules = require('../../validation/rules');
const { asyncHandler, ValidationFailed, HttpError } = require('../../middleware/errors');

/** POST /api/admin/test-email { to? } — sends a test mail, to the admin unless `to` is given */
exports.testEmail = asyncHandler(async (req, res) => {
  const to = req.body.to || req.user.email;
  const fields = rules.emailOnly({ email: to });
  if (Object.keys(fields).length) throw new ValidationFailed({ to: fields.email });
  try {
    const info = await accounts.sendTestMail(to, req.user);
    res.status(202).json({ message: `test e-mail sent to ${to}`, messageId: info && info.messageId });
  } catch (err) {
    console.error('[mail] test e-mail failed:', err.message);
    throw new HttpError(502, 'the mail provider did not accept the message; check MAIL_* settings');
  }
});
