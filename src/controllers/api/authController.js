/**
 * ApiAuthController — client sends e-mail + password, server answers with a token.
 * Every following request carries `Authorization: Bearer <token>`.
 */
const accounts = require('../../services/accountService');
const settings = require('../../config/settings');
const { asyncHandler, ValidationFailed } = require('../../middleware/errors');

const NEUTRAL = 'If an account with this e-mail exists, we have sent it a link.';

/** POST /api/login */
exports.login = asyncHandler(async (req, res) => {
  const { user, token } = await accounts.login(req.body.email, req.body.password);
  res.status(200).json({
    token,
    tokenType: 'Bearer',
    expiresIn: settings.auth.tokenTtl,
    user,
  });
});

/** GET /api/me — the logged-in user, without the password hash */
exports.me = (req, res) => {
  res.status(200).json(req.user);
};

/** POST /api/verify-email { token } */
exports.verifyEmail = asyncHandler(async (req, res) => {
  const user = await accounts.verifyEmail(req.body.token);
  if (!user) throw new ValidationFailed('this link is invalid, already used or expired');
  res.status(200).json({ message: 'e-mail verified', user });
});

/** POST /api/resend-verification { email } — same answer whether the account exists or not */
exports.resendVerification = asyncHandler(async (req, res) => {
  await accounts.resendVerification(req.body.email);
  res.status(202).json({ message: NEUTRAL });
});

/** POST /api/forgot-password { email } — same answer whether the account exists or not */
exports.forgotPassword = asyncHandler(async (req, res) => {
  await accounts.forgotPassword(req.body.email);
  res.status(202).json({ message: NEUTRAL });
});

/** POST /api/reset-password { token, password } */
exports.resetPassword = asyncHandler(async (req, res) => {
  const user = await accounts.resetPassword(req.body.token, { password: req.body.password });
  if (!user) throw new ValidationFailed('this link is invalid, already used or expired');
  res.status(200).json({ message: 'password changed; you can log in now' });
});

exports.NEUTRAL = NEUTRAL;
