const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { start } = require('./helpers');

let t;
before(async () => { t = await start(); });
after(async () => { await t.stop(); });

test('health answers 200 with the database up', async () => {
  const res = await t.api('GET', '/api/health');
  assert.equal(res.status, 200);
  assert.equal(res.body.status, 'ok');
  assert.equal(res.body.checks.database, 'up');
});

test('sign-up creates a graduate, hides the hash and sends the verification mail', async () => {
  const email = `new.${Date.now()}@test.local`;
  const res = await t.api('POST', '/api/users', {
    body: { name: 'New Grad', email, password: 'Secret-pass-1', role: 'admin' },
  });
  assert.equal(res.status, 201);
  assert.equal(res.body.role, 'graduate', 'a guest cannot choose the admin role');
  assert.equal(res.body.password_hash, undefined);
  assert.equal(res.body.passwordHash, undefined);
  assert.equal(res.body.verificationEmailSent, true);

  const mail = t.lastMailTo(email);
  assert.ok(mail, 'a verification e-mail was sent');
  assert.match(mail.text, /verify-email\?token=/);

  const refused = await t.api('POST', '/api/login', { body: { email, password: 'Secret-pass-1' } });
  assert.equal(refused.status, 403, 'login waits for e-mail verification');

  const verified = await t.api('POST', '/api/verify-email', { body: { token: t.tokenIn(mail) } });
  assert.equal(verified.status, 200);
  const again = await t.api('POST', '/api/verify-email', { body: { token: t.tokenIn(mail) } });
  assert.equal(again.status, 400, 'a verification link works once');

  const ok = await t.api('POST', '/api/login', { body: { email, password: 'Secret-pass-1' } });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.tokenType, 'Bearer');
});

test('duplicate e-mail is a 409', async () => {
  const { user } = await t.member();
  const res = await t.api('POST', '/api/users', { body: { name: 'Copy', email: user.email, password: 'Secret-pass-1' } });
  assert.equal(res.status, 409);
});

test('login: wrong password 401, missing fields 400, token opens /api/me', async () => {
  const { user, token } = await t.member();
  const wrong = await t.api('POST', '/api/login', { body: { email: user.email, password: 'nope-nope-nope' } });
  assert.equal(wrong.status, 401);
  const missing = await t.api('POST', '/api/login', { body: {} });
  assert.equal(missing.status, 400);
  assert.ok(missing.body.fields.email);

  const me = await t.api('GET', '/api/me', { token });
  assert.equal(me.status, 200);
  assert.equal(me.body.email, user.email);
});

test('no token 401, bad token 401', async () => {
  assert.equal((await t.api('GET', '/api/me')).status, 401);
  assert.equal((await t.api('GET', '/api/me', { token: 'garbage' })).status, 401);
});

test('forgot / reset password: neutral answer, single-use link, old tokens die', async () => {
  const { user, token } = await t.member();

  const unknown = await t.api('POST', '/api/forgot-password', { body: { email: 'nobody@test.local' } });
  const known = await t.api('POST', '/api/forgot-password', { body: { email: user.email } });
  assert.equal(unknown.status, 202);
  assert.equal(known.status, 202);
  assert.deepEqual(unknown.body, known.body, 'no account enumeration');

  const mail = t.lastMailTo(user.email);
  assert.match(mail.text, /reset-password\?token=/);
  const resetToken = t.tokenIn(mail);

  const weak = await t.api('POST', '/api/reset-password', { body: { token: resetToken, password: 'short' } });
  assert.equal(weak.status, 400);

  const done = await t.api('POST', '/api/reset-password', { body: { token: resetToken, password: 'Brand-new-pass-2' } });
  assert.equal(done.status, 200);
  const reused = await t.api('POST', '/api/reset-password', { body: { token: resetToken, password: 'Another-pass-3' } });
  assert.equal(reused.status, 400);

  assert.equal((await t.api('GET', '/api/me', { token })).status, 401, 'sessions from before the reset are logged out');
  const login = await t.api('POST', '/api/login', { body: { email: user.email, password: 'Brand-new-pass-2' } });
  assert.equal(login.status, 200);
});

test('roles: graduate cannot use admin tools, admin can send the test e-mail', async () => {
  const grad = await t.member();
  const admin = await t.member({ role: 'admin' });

  const denied = await t.api('POST', '/api/admin/test-email', { token: grad.token, body: {} });
  assert.equal(denied.status, 403);

  const sent = await t.api('POST', '/api/admin/test-email', { token: admin.token, body: { to: 'inbox@test.local' } });
  assert.equal(sent.status, 202);
  assert.ok(t.lastMailTo('inbox@test.local'));

  const badTo = await t.api('POST', '/api/admin/test-email', { token: admin.token, body: { to: 'not-an-email' } });
  assert.equal(badTo.status, 400);
});

test('a graduate edits only their own profile and cannot promote themselves', async () => {
  const a = await t.member();
  const b = await t.member();
  const other = await t.api('PATCH', `/api/users/${b.user.id}`, { token: a.token, body: { department: 'X' } });
  assert.equal(other.status, 403);

  const promote = await t.api('PATCH', `/api/users/${a.user.id}`, { token: a.token, body: { role: 'admin' } });
  assert.equal(promote.status, 403);

  const self = await t.api('PATCH', `/api/users/${a.user.id}`, { token: a.token, body: { department: 'MIS' } });
  assert.equal(self.status, 200);
  assert.equal(self.body.department, 'MIS');
  assert.equal(self.body.role, 'graduate');
});
