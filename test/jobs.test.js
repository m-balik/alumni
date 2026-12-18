const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { start } = require('./helpers');

let t;
let owner;
let seeker;
before(async () => {
  t = await start();
  owner = await t.member();
  seeker = await t.member();
});
after(async () => { await t.stop(); });

const post = (who, body) => t.api('POST', `/api/users/${who.user.id}/jobs`, { token: who.token, body });

test('ddd.md rules: title required and max 120, company required, city/description optional', async () => {
  const empty = await post(owner, {});
  assert.equal(empty.status, 400);
  assert.ok(empty.body.fields.title);
  assert.ok(empty.body.fields.company);
  assert.equal(empty.body.fields.city, undefined);
  assert.equal(empty.body.fields.description, undefined);

  const long = await post(owner, { title: 'x'.repeat(121), company: 'Acme' });
  assert.equal(long.status, 400);
  assert.match(long.body.fields.title, /120/);

  const wrongType = await post(owner, { title: 42, company: ['a'] });
  assert.equal(wrongType.status, 400);

  const minimal = await post(owner, { title: 'Backend Developer', company: 'Acme' });
  assert.equal(minimal.status, 201);
  assert.ok(!Number.isNaN(Date.parse(minimal.body.createdAt)), 'the posting date is in the answer');
});

test('posting for someone else is 403, without a token 401', async () => {
  const forOther = await t.api('POST', `/api/users/${owner.user.id}/jobs`, {
    token: seeker.token, body: { title: 'Fake', company: 'Fake' },
  });
  assert.equal(forOther.status, 403);
  const anonymous = await t.api('POST', `/api/users/${owner.user.id}/jobs`, { body: { title: 'A', company: 'B' } });
  assert.equal(anonymous.status, 401);
});

test('apply, no duplicate, owner moves status, seeker withdraws', async () => {
  const job = await post(owner, { title: 'Data Analyst', company: 'NexGraduate', city: 'Istanbul' });
  assert.equal(job.status, 201);
  const id = job.body.id;

  const applied = await t.api('POST', `/api/jobs/${id}/applications`, { token: seeker.token, body: {} });
  assert.equal(applied.status, 201);
  const twice = await t.api('POST', `/api/jobs/${id}/applications`, { token: seeker.token, body: {} });
  assert.equal(twice.status, 409);

  const ownApply = await t.api('POST', `/api/jobs/${id}/applications`, { token: owner.token, body: {} });
  assert.ok([400, 403, 409].includes(ownApply.status), 'the owner cannot apply to their own posting');

  const notOwner = await t.api('PATCH', `/api/jobs/${id}/applications/${seeker.user.id}`, {
    token: seeker.token, body: { status: 'offer' },
  });
  assert.equal(notOwner.status, 403);

  const badStatus = await t.api('PATCH', `/api/jobs/${id}/applications/${seeker.user.id}`, {
    token: owner.token, body: { status: 'hired!' },
  });
  assert.equal(badStatus.status, 400);

  const moved = await t.api('PATCH', `/api/jobs/${id}/applications/${seeker.user.id}`, {
    token: owner.token, body: { status: 'interview' },
  });
  assert.equal(moved.status, 200);

  const mine = await t.api('GET', `/api/users/${seeker.user.id}/applications`, { token: seeker.token });
  assert.equal(mine.status, 200);
  assert.ok(JSON.stringify(mine.body).includes('interview'));

  const withdrawn = await t.api('DELETE', `/api/jobs/${id}/applications/${seeker.user.id}`, { token: seeker.token });
  assert.equal(withdrawn.status, 204);
});

test('only the owner or an admin may edit or delete a posting', async () => {
  const admin = await t.member({ role: 'admin' });
  const job = await post(owner, { title: 'QA Engineer', company: 'NexGraduate' });
  const id = job.body.id;

  assert.equal((await t.api('PATCH', `/api/jobs/${id}`, { token: seeker.token, body: { city: 'Ankara' } })).status, 403);
  assert.equal((await t.api('PATCH', `/api/jobs/${id}`, { token: owner.token, body: { city: 'Ankara' } })).status, 200);
  assert.equal((await t.api('DELETE', `/api/jobs/${id}`, { token: admin.token })).status, 204);
  assert.equal((await t.api('GET', `/api/jobs/${id}`)).status, 404);
});

test('unknown ids and non-numeric ids are 404 with a reason', async () => {
  const missing = await t.api('GET', '/api/jobs/999999');
  assert.equal(missing.status, 404);
  assert.ok(missing.body.reason || missing.body.error);
  assert.equal((await t.api('GET', '/api/jobs/abc')).status, 404);
});
