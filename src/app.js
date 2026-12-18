/**
 * The pipeline. Every request walks these steps top to bottom; the order is code.
 * README.md › Middleware lists the same order with the reason for each step.
 */
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const methodOverride = require('method-override');
const swaggerUi = require('swagger-ui-express');

const settings = require('./config/settings');
const swaggerDocument = require('./docs/swagger.json');
const basicRoutes = require('./routes/basic');
const apiRoutes = require('./routes/api');
const webRoutes = require('./routes/web');
const logger = require('./middleware/logger');
const csrf = require('./middleware/csrf');
const flash = require('./middleware/flash');
const { identifyPage } = require('./middleware/auth');
const { notFound, errorHandler } = require('./middleware/errors');
const policy = require('./policies');
const captcha = require('./services/captchaService');

const app = express();

app.set('trust proxy', 1); // Render / Coolify put one proxy in front: real client IP + HTTPS
app.disable('x-powered-by');
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

/* 1. security headers (Content-Security-Policy allows only what the pages really load) */
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", 'https://challenges.cloudflare.com'],
      frameSrc: ['https://challenges.cloudflare.com'],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      fontSrc: ["'self'", 'https://fonts.gstatic.com'],
      imgSrc: ["'self'", 'data:'],
      connectSrc: ["'self'", 'https://challenges.cloudflare.com'],
      formAction: ["'self'"],
      frameAncestors: ["'none'"],
      upgradeInsecureRequests: settings.secureCookies ? [] : null,
    },
  },
}));

/* 2. static files: answered before anything else, never logged as errors */
app.use(express.static(path.join(__dirname, 'public'), { maxAge: settings.isProduction ? '1d' : 0 }));

/* 3. logger: one line per request (time, method, path, status, ms); 5xx also to logs/error.log */
app.use(logger);

/* 4. cookies and bodies */
app.use(cookieParser());
app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: false, limit: '100kb' }));

/* 5. Swagger: a page that lists and tries the API */
app.use('/api/swagger', swaggerUi.serve, swaggerUi.setup(swaggerDocument, {
  customSiteTitle: 'NexGraduate — API',
  swaggerOptions: { persistAuthorization: true },
}));

/* 6. week 02 exercises */
app.use('/', basicRoutes);

/* 7. the JSON API: Bearer auth -> ownership -> validation -> controller (see routes/api.js) */
app.use('/api', apiRoutes);
app.use('/api', notFound); // an unknown /api path is a JSON 404, never a page

/* 8. the pages: forms can send PATCH/DELETE, CSRF check, one-time messages, who is logged in */
app.use(methodOverride((req) => (req.query && req.query._method ? String(req.query._method).toUpperCase() : undefined)));
app.use(csrf);
app.use(flash);
app.use(identifyPage);
app.use((req, res, next) => {
  res.locals.path = req.path;
  res.locals.policy = policy;
  res.locals.captchaSiteKey = captcha.siteKey();
  res.locals.errors = {};
  res.locals.initials = (name) => String(name || '?').trim().split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase();
  res.locals.formatDate = (d) => (d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
  next();
});
app.use('/', webRoutes);

/* 9. the guardians: nothing matched -> 404; something threw -> 4xx with a reason, 5xx without */
app.use(notFound);
app.use(errorHandler);

module.exports = app;
