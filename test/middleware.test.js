const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { start } = require('./helpers');

let t;
before(async () => { t = await start(); });
after(async () => { await t.stop(); });

test('404 guardian: JSON with a reason for the API', async () => {
  const res = await t.api('GET', '/api/does-not-exist');
  assert.equal(res.status, 404);
  assert.deepEqual(res.body, { error: 'not found', reason: 'no route for GET /api/does-not-exist' });
});

test('404 guardian: the generic 404 page for browsers', async () => {
  const res = await t.page('/no/such/page');
  assert.equal(res.status, 404);
  assert.match(res.headers.get('content-type'), /html/);
  assert.match(res.text, /404/);
});

test('broken JSON is a 400, not a 500', async () => {
  const res = await fetch(`${t.base}/api/login`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"email":',
  });
  assert.equal(res.status, 400);
});

test('pages need a CSRF token for POST', async () => {
  const res = await fetch(`${t.base}/login`, {
    method: 'POST',
    redirect: 'manual',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: 'email=a%40b.c&password=x',
  });
  assert.equal(res.status, 403);
});

test('members-only pages send guests to the login page', async () => {
  const res = await t.page('/dashboard');
  assert.equal(res.status, 303);
  assert.equal(res.headers.get('location'), '/login?next=%2Fdashboard');
});

test('security headers are set', async () => {
  const res = await t.page('/');
  assert.equal(res.status, 200);
  assert.ok(res.headers.get('content-security-policy'));
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(res.headers.get('x-powered-by'), null);
});
