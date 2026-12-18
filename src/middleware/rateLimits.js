/**
 * Brakes on the doors attackers knock on: login, resend, forgot-password, sign-up.
 * Counted per IP address. The API answers 429 JSON, the pages re-render with a message.
 */
const rateLimit = require('express-rate-limit');
const settings = require('../config/settings');
const { isApi } = require('./errors');

const make = (limit, windowMinutes, message) => rateLimit({
  windowMs: windowMinutes * 60 * 1000,
  limit,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skip: () => settings.isTest && process.env.RATE_LIMIT_IN_TESTS !== 'true',
  handler: (req, res) => {
    if (isApi(req)) return res.status(429).json({ error: message });
    return res.status(429).render('errors/error', { title: 'Slow down', status: 429, message });
  },
});

module.exports = {
  login: make(10, 15, 'Too many login attempts. Try again in 15 minutes.'),
  mailLink: make(5, 15, 'Too many requests. Try again in 15 minutes.'),
  signup: make(10, 60, 'Too many sign-ups from this network. Try again later.'),
};
