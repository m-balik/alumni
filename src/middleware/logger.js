/**
 * Logger middleware: one line per request on the terminal.
 *
 *   10:20:30 | POST   | /api/users/1/jobs                        | 201 | 18ms
 *
 * Every 5xx is also appended to logs/error.log, together with the stack
 * the error guardian hands over through `res.locals.error`.
 */
const fs = require('fs');
const path = require('path');

const LOG_DIR = path.join(__dirname, '..', '..', 'logs');
const LOG_FILE = path.join(LOG_DIR, 'error.log');

try {
  fs.mkdirSync(LOG_DIR, { recursive: true });
} catch (err) {
  console.error('[log] cannot create logs/:', err.message);
}

const pad = (n) => String(n).padStart(2, '0');

function clock(d = new Date()) {
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

/** query strings may carry tokens (?token=...) — never write them to a log */
function safePath(url) {
  return url.replace(/([?&](token|password)=)[^&]*/gi, '$1***');
}

function appendError(text) {
  fs.appendFile(LOG_FILE, text, (err) => {
    if (err) console.error('[log] cannot write logs/error.log:', err.message);
  });
}

function logger(req, res, next) {
  const start = process.hrtime.bigint();

  res.on('finish', () => {
    const ms = Number(process.hrtime.bigint() - start) / 1e6;
    const status = res.statusCode;
    const route = safePath(req.originalUrl);
    const line = `${clock()} | ${req.method.padEnd(6)} | ${route.padEnd(40)} | ${status} | ${Math.round(ms)}ms`;

    if (process.env.NODE_ENV !== 'test') console.log(line);

    if (status >= 500) {
      const err = res.locals.error;
      const stack = err ? `\n${err.stack || err.message || err}` : '';
      appendError(`[${new Date().toISOString()}] ${line}${stack}\n\n`);
    }
  });

  next();
}

logger.LOG_FILE = LOG_FILE;
module.exports = logger;
