# NexGraduate — Alumni & Career Network

[![CI](https://github.com/m-balik/alumni/actions/workflows/ci.yml/badge.svg)](https://github.com/m-balik/alumni/actions/workflows/ci.yml)

**NexGraduate** is the alumni and career network of Istanbul University MIS. Graduates post the
roles their teams are hiring for; students and other graduates apply with one click; the poster
moves each application from *applied* to *interview*, *offer* or *rejected*. One system answers
twice: HTML pages for people and a JSON API (with Swagger UI) for programs.

| | |
|---|---|
| **Live** | `https://nexgraduate.onrender.com` — health: [`/api/health`](https://nexgraduate.onrender.com/api/health) *(see [Deployment](#deployment))* |
| **API docs** | `/api/swagger` |
| **Design** | [brand.md](brand.md) · [DESIGN.md](DESIGN.md) · [docs/design/references.md](docs/design/references.md) |
| **Domain** | [ddd.md](ddd.md) — tables, roles, who-may-do-what, input rules, middleware |

![Home page](docs/design/after-home.png)

---

## Contents

1. [What it does](#what-it-does)
2. [Run it locally](#run-it-locally)
3. [Architecture and layers](#architecture-and-layers)
4. [Auth](#auth)
5. [Outside services](#outside-services)
6. [Middleware, errors and logs](#middleware-errors-and-logs)
7. [The API](#the-api)
8. [Brand and design](#brand-and-design)
9. [Tests and CI](#tests-and-ci)
10. [Deployment](#deployment)
11. [Troubleshooting](#troubleshooting)
12. [Weekly log](#weekly-log)

---

## What it does

- **Members.** Sign up, verify the e-mail, log in. A member is a `graduate` or an `admin`.
  Students are members too: `isAlumni` and `graduationYear` are fields, not a second list.
- **Job postings.** A member posts roles (one user → many postings), edits or closes them.
- **Applications.** Members apply to postings (many ↔ many, never twice, never to their own).
  The poster sees the applicants and moves each through `applied → interview → offer / rejected`.
- **Announcements.** Admins publish news; everyone reads them.
- **Admin panel.** Members, roles, the health of every outside service, a test e-mail button.
- **E-mail.** Verification on sign-up, password reset, test mail — through Mailtrap.

---

## Run it locally

You need **Docker**. Nothing else.

```bash
git clone https://github.com/m-balik/alumni.git
cd alumni
cp .env.example .env        # set DB_PASSWORD; ADMIN_EMAIL / ADMIN_PASSWORD for your own admin
docker compose up --build
```

On start the app waits for the database, runs the migrations, fills an empty database with demo
rows and creates `ADMIN_EMAIL` as a verified admin.

| What | Where |
|---|---|
| The site | http://localhost:3000 |
| Swagger UI | http://localhost:3000/api/swagger |
| Health | http://localhost:3000/api/health |
| Every e-mail the app sends (Mailpit, the local stand-in for Mailtrap) | http://localhost:8025 |
| The database (DBeaver) | `localhost:5433`, user/password from `.env` |

**Demo accounts** (password `NexGraduate2026!` for every one):

| E-mail | Role locally | Role on the live site |
|---|---|---|
| `ada@ogr.iu.edu.tr` | admin | graduate (`DEMO_ADMIN=false`: the password is public) |
| `can@ogr.iu.edu.tr` | graduate | graduate |
| `elif@ogr.iu.edu.tr` | graduate (student) | graduate (student) |

Without Docker: `npm install`, a local PostgreSQL, `DB_HOST=localhost` in `.env`, then `npm start`
(it migrates itself) or `npm run dev` (restarts on every change).

| Command | What it does |
|---|---|
| `docker compose down` | stop; the data survives in the named volume |
| `docker compose down -v` | stop and delete the volume; the next start migrates and seeds again |
| `npm test` | the test suite (needs a PostgreSQL; uses `<DB_NAME>_test`) |
| `npm run migrate` / `npm run seed` / `npm run db:reset` | the sequelize-cli commands, by hand |

---

## Architecture and layers

```
request ─► middleware ─► route ─► controller ─► service ─► provider (outside world)
                                      │            │
                                      ▼            ▼
                                    model ◄──── policy / validation
                                      │
                                      ▼
                                 PostgreSQL
```

| Layer | Folder | Knows about | Never does |
|---|---|---|---|
| **Routes** | `src/routes/` | URL + method → middleware chain → controller | logic |
| **Middleware** | `src/middleware/` | logger, auth, CSRF, flash, validation, 404/5xx guardians | business rules |
| **Controllers** | `src/controllers/api` (JSON), `src/controllers/pages` (HTML) | HTTP: read the request, pick a status code, answer | SQL, SMTP |
| **Services** | `src/services/` | the use cases: sign-up, login, reset, mail, captcha, notify | `req` / `res` |
| **Providers** | inside each service | nodemailer → SMTP (Mailtrap), Turnstile API, Telegram API | — |
| **Policies** | `src/policies/` | who may do what (the matrix in [ddd.md](ddd.md)) | — |
| **Validation** | `src/validation/rules.js` | the input rules of ddd.md, written once | — |
| **Models** | `src/models/` | tables, relations, queries | HTTP |
| **Views** | `src/views/` | EJS templates on the [DESIGN.md](DESIGN.md) system | queries |

The two controllers per resource (API and pages) call the **same** services and models, so a rule
is never written twice. Changing the mail provider means changing `MAIL_*` in the environment —
the controller → service → provider chain does not change.

| Choice | Why | Its weakness |
|---|---|---|
| Node.js + Express | one language, explicit request/response, huge ecosystem | single-threaded: CPU-heavy work blocks |
| PostgreSQL + Sequelize | real foreign keys and unique constraints; migrations | an ORM hides the SQL; a careless `include` is expensive |
| EJS | plain HTML with holes; server-rendered, fast, no build step | no component model |
| JWT in an HttpOnly cookie (pages) / Bearer header (API) | one token format for both clients, stateless | a token cannot be recalled before it expires — solved with the password-version claim (below) |
| Docker | the same image locally, in CI and on Render | the first build is slow |

---

## Auth

Roles, rights and the token flow are specified in [ddd.md §3](ddd.md).

```
client                                   server
  │  POST /api/login {email, password}     │
  │ ─────────────────────────────────────► │  bcrypt.compare → sign JWT {sub, pv, exp}
  │ ◄───────────────────────────────────── │  200 {token}
  │  GET /api/me                           │
  │  Authorization: Bearer <token>         │
  │ ─────────────────────────────────────► │  verify signature, expiry, password version
  │ ◄───────────────────────────────────── │  200 {user}     (401 if anything is wrong)
```

- **Roles.** `guest` (not logged in), `graduate`, `admin`. Sign-up always makes a `graduate`;
  only an admin can grant `admin`, and nobody can change their own role.
- **Pages** keep the same JWT in the `nexgraduate_session` cookie (`HttpOnly`, `SameSite=Lax`,
  `Secure` on HTTPS) and protect every form with a CSRF token.
- **Passwords** are bcrypt-hashed. Wrong e-mail and wrong password give the same answer.
- **E-mail verification** is required before the first login (link valid 24 h, single use).
- **Password reset** links are valid 30 min and single use. A reset **logs out every old session**:
  the token carries a fingerprint of the password hash (`pv`), which no longer matches.
- **Rate limits** on login, sign-up and the mail links. Optional **captcha** (Turnstile) on sign-up.
- **Navigation by role.** Guests see *Jobs, News, About, Log in, Join*; members *Dashboard, Members,
  Jobs, News* and their own profile; admins also *Admin*. The server checks every right again — hiding a link is not security.
- **Admin panel** (`/admin`): members and roles, service status, test e-mail.
- **User pages:** `/dashboard` (my postings, applicants, my applications), `/users/:id`, `/users/:id/edit`.

Make yourself admin: set `ADMIN_EMAIL` and `ADMIN_PASSWORD` and restart — the account is created,
or an existing one is promoted and verified.

---

## Outside services

```
              ┌──────────► Mailtrap (SMTP)        mail: verify, reset, test
   Server ────┼──────────► Cloudflare Turnstile   captcha on sign-up
              └──────────► Telegram Bot API       "new role posted" message
```

| Service | Why | Code | Settings | When it is off |
|---|---|---|---|---|
| **Mailing — Mailtrap** | sign-up verification, password reset, admin test mail | `services/mailService.js`, `services/emails.js` | `MAIL_HOST`, `MAIL_PORT`, `MAIL_USER`, `MAIL_PASS`, `MAIL_FROM` | `/api/health` reports it; sign-up still works, the mail is logged |
| **Captcha — Turnstile** (the service of my choice) | stops sign-up bots | `services/captchaService.js` | `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | no captcha on the form |
| **Notify — Telegram** | posts every new role to the department channel | `services/notifyService.js` | `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | nothing is sent |

**Mailtrap setup:** sign up at [mailtrap.io](https://mailtrap.io) → *Email Testing* → *Inboxes* →
your inbox → *SMTP* → copy host `sandbox.smtp.mailtrap.io`, port `2525`, username and password into
`MAIL_*`. Then log in as admin → **Admin → Send test e-mail**; the mail appears in the Mailtrap inbox.
Locally, Docker Compose points the same code at Mailpit instead (http://localhost:8025).

Every outside call has a 5-second limit, so a slow provider cannot hang a request.

---

## Middleware, errors and logs

The order (from `src/app.js`, specified in [ddd.md §7](ddd.md)):

```
logger → security headers → body parsers (JSON / form) → cookies → flash → CSRF (pages)
→ identify user → routes → 404 guardian → 5xx guardian
```

**Logger** — one line per request in the terminal:

```
09:55:33 | POST   | /api/users/1/jobs                        | 403 | 2ms
09:55:34 | GET    | /api/nope                                | 404 | 1ms
09:56:00 | GET    | /api/health                              | 200 | 8ms
```

**404 guardian** — an unknown route answers with the reason, as JSON under `/api` and as the
generic 404 page everywhere else:

```json
{ "error": "not found", "reason": "no route for GET /api/nope" }
```

**5xx guardian** — the client gets `{"error":"internal error"}` (or the friendly error page); the
full error with its stack goes to the terminal and to **`logs/error.log`**.

**Validation** (ddd.md §6, JobPosting): `title` required, max 120 · `company` required ·
`city` and `description` optional · wrong types are refused.

```json
{ "error": "validation failed", "fields": { "title": "title must be 120 characters or fewer", "company": "company is required" } }
```

**Before and after (week 07, tried with Postman):**

| Invalid request | Before | After |
|---|---|---|
| `GET /api/nope` | `{"error":"Not Found","path":...}` | 404 `{"error":"not found","reason":"no route for GET /api/nope"}` |
| `POST /api/users/1/jobs {"title":123,"company":true}` | **201** — wrong types were saved | 400 with `fields` |
| `POST` with a 121-character title | 201 | 400 `title must be 120 characters or fewer` |
| `POST /api/jobs/1/applications {"userId":2}` with no login | 201 — anyone could apply as anyone | 401; the applicant is always the logged-in user |
| An unexpected crash | the raw error message reached the client | 500 `{"error":"internal error"}` + `logs/error.log` |

A broken JSON body answers 400 `{"error":"the request body is not valid JSON"}`.

**Order test:** moving the 404 guardian above the routes makes *every* request answer 404 —
the guardians must be last.

---

## The API

Full, testable list: **Swagger UI at `/api/swagger`** (press *Authorize*, paste the token from
`POST /api/login`). Postman: import `postman/alumni.postman_collection.json` — run *01 · Auth →
Login as admin* first; folder *07 · Invalid requests* is the week 07 exercise.

| Method | Path | Who | Answer |
|---|---|---|---|
| GET | `/api/health` | anyone | 200 `{status, checks}` · 503 if the database is down |
| POST | `/api/login` | anyone | 200 `{token, user}` · 401 · 403 not verified |
| GET | `/api/me` | member | 200 · 401 |
| POST | `/api/verify-email` · `/api/resend-verification` | anyone | 200 · 202 |
| POST | `/api/forgot-password` · `/api/reset-password` | anyone | 202 (same answer for every e-mail) · 200 |
| GET | `/api/users` · `/api/users/:id` | member | 200 · 404 |
| POST | `/api/users` | guest (sign-up) / admin | 201 · 400 · 409 |
| PUT / PATCH | `/api/users/:id` | self / admin | 200 · 403 |
| DELETE | `/api/users/:id` | admin | 204 |
| GET | `/api/jobs?q=&open=true` · `/api/jobs/:id` · `/api/users/:id/jobs` | anyone | 200 |
| POST | `/api/users/:id/jobs` | self / admin | 201 · 400 · 403 |
| PATCH / DELETE | `/api/jobs/:id` | owner / admin | 200 / 204 · 403 |
| GET / POST | `/api/jobs/:id/applications` | owner / member | 200 · 201 · 409 twice |
| PATCH | `/api/jobs/:id/applications/:userId` `{status}` | owner / admin | 200 |
| DELETE | `/api/jobs/:id/applications/:userId` | applicant / admin | 204 |
| GET | `/api/users/:id/applications` | self / admin | 200 |
| GET · POST · PATCH · DELETE | `/api/announcements[/:id]` | anyone reads, admin writes | 200 / 201 / 204 |
| POST | `/api/admin/test-email` `{to?}` | admin | 202 · 502 provider error |

Pages: `/`, `/jobs`, `/jobs/:id`, `/announcements`, `/about`, `/register`, `/login`,
`/forgot-password`, `/reset-password`, `/verify-email`, `/dashboard`, `/users`, `/users/:id[/edit]`,
`/admin`. Week 02 routes: `/hello`, `/hello/:name`, `/sum/:a/:b`, `/about`.

```bash
TOKEN=$(curl -s -X POST localhost:3000/api/login -H "Content-Type: application/json" \
  -d '{"email":"ada@ogr.iu.edu.tr","password":"NexGraduate2026!"}' | node -pe "JSON.parse(require('fs').readFileSync(0)).token")
curl -s localhost:3000/api/me -H "Authorization: Bearer $TOKEN"
curl -s -X POST localhost:3000/api/users/1/jobs -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" -d '{"title":"Junior Data Analyst","company":"Arçelik","location":"İstanbul"}'
```

---

## Brand and design

- **[brand.md](brand.md)** — name, audience, promise, voice, colours, type, logo.
- **[DESIGN.md](DESIGN.md)** — the design system in the [awesome-design-md](https://github.com/VoltAgent/awesome-design-md)
  format: colour roles with contrast ratios, typography, components, layout, page-by-page rules.
- **[docs/design/references.md](docs/design/references.md)** — what was taken from
  [styles.refero.design](https://styles.refero.design) and awesome-design-md, and why the old design was replaced.

The homepage was designed on the temporary branch `design/homepage`, then merged into `main`;
every other page followed, page by page.

| Before | After |
|---|---|
| ![before](docs/design/before-home.png) | ![after](docs/design/after-home.png) |

| Jobs | Dashboard | Admin | Mobile |
|---|---|---|---|
| ![](docs/design/after-jobs.png) | ![](docs/design/after-dashboard.png) | ![](docs/design/after-admin.png) | ![](docs/design/after-mobile.png) |

---

## Tests and CI

`npm test` runs the `node:test` suite in `test/` against a real PostgreSQL test database and a
fake mail outbox: health, sign-up → verify mail, login, `/api/me`, forgot/reset (old sessions die),
admin test mail, role rules, the ddd.md validation rules, the apply/status/withdraw flow, the 404
and 5xx guardians, CSRF and the security headers.

GitHub Actions (`.github/workflows/ci.yml`) runs on every push: the tests on PostgreSQL 16, then
builds the Docker image, starts it the way Render does and waits for `/api/health` = 200.

---

## Deployment

### Free — Render (what the live site uses)

`render.yaml` is the Render version of `docker-compose.yml`: the web service from the `Dockerfile`
plus a managed PostgreSQL, with `DATABASE_URL` wired in.

1. [render.com](https://render.com) → sign in with GitHub → **New → Blueprint** → pick `m-balik/alumni` → **Apply**.
2. Render asks for the secret keys once:
   `ADMIN_EMAIL`, `ADMIN_PASSWORD` (your admin), `MAIL_USER`, `MAIL_PASS` (Mailtrap SMTP);
   Turnstile and Telegram may stay empty.
3. Wait for the first deploy (~5 min). Open `https://<service>.onrender.com/api/health` → `200`.
4. Every push to `main` deploys again.

Notes: the free web service sleeps after 15 min without traffic, so the first request after that
takes ~1 minute. A free Render database expires after 30 days — for a permanent free database use
[Neon](https://neon.tech) (PostgreSQL) and put its URL in `DATABASE_URL` with `DB_SSL=true`.
The course board also lists **MySQL → TiDB Cloud** as a free option; this project is PostgreSQL,
so Render PostgreSQL / Neon play that role.

### Paid — Hetzner or DigitalOcean with Coolify

1. Rent a small VPS (Hetzner CX22 / DigitalOcean 2 GB), `ssh root@<ip>`.
2. Install Coolify: `curl -fsSL https://cdn.coollabs.io/coolify/install.sh | bash`, open `http://<ip>:8000`.
3. **Project → New resource → PostgreSQL** (copy its internal URL).
4. **New resource → GitHub → `m-balik/alumni` → Dockerfile**, set the same environment as `render.yaml`
   (`DATABASE_URL`, `JWT_SECRET`, `ADMIN_*`, `MAIL_*`, `APP_URL=https://your-domain`), health check `/api/health`.
5. **Deploy**. Coolify adds HTTPS and redeploys on every push.

---

## Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| `[db] startup failed` | wrong `DB_*` / `DATABASE_URL` | check `.env`; `docker compose down -v && docker compose up --build` |
| `JWT_SECRET must be set in production` | missing secret | set `JWT_SECRET` (Render generates one) |
| `/api/health` says `"mail":"unreachable"` | wrong Mailtrap credentials | copy them again from Mailtrap → Inbox → SMTP |
| "Please verify your e-mail first" | the account is not verified | open the link in Mailtrap / Mailpit, or *Resend verification* |
| 429 Too Many Requests | rate limit on login / mail links | wait 15 minutes |
| 403 "invalid form token" | the page was open too long | reload the page and send again |
| Port 3000 / 5433 in use | another program | change `APP_PORT` / `DB_PORT_HOST` in `.env` |

---

## Weekly log

| Week | Delivered |
|---|---|
| 01 | README with the project decisions (stack and weaknesses above) |
| 02 | `/`, `/hello`, `/hello/:name`, `/sum/:a/:b`, `/about` |
| 03 | CRUD on `/api/users` + Swagger UI at `/api/swagger` |
| 04 | MVC: models, API and page controllers, views; announcements |
| 05 | ddd.md, Docker Compose, `.env.example`, migrations, factories and seed |
| 06 | `job_postings` and `applications`, foreign keys, many-to-many, nested routes |
| 07 | ddd.md rules, logger, 404 and 5xx guardians, `logs/error.log`, generic 404 page |
| 09 | brand.md, DESIGN.md, a new design for every page |
| 10 | roles in ddd.md, register, login/logout, auth middleware, admin panel, navigation by role, user pages |
| 11 | service layer: mail on Mailtrap, mail on register, forgot password, admin test mail, Turnstile + Telegram |
| 12 | CI, `render.yaml`, live on Render |

**AI assistant:** used to type the syntax and to review. The decisions — routes, schema, delete
rule, status codes, roles — are documented in ddd.md and defended in this README.
