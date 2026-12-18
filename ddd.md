# ddd.md — Domain & Database Design

**NexGraduate · Alumni & Career Network**

This document is the **source of truth**. The tables, the input rules, the roles and the
middleware are designed here first; the code follows. Tables change **only through migrations**,
and a change travels as a *new* migration — never as an edit to one that has already run.

---

## 1. What the system remembers

| Thing | Why it exists |
|---|---|
| **users** | Students and graduates — the people. Being an alumnus is a *field*, not a separate list. Each user has a **role**. |
| **job_postings** | Jobs published by members. One user has many postings; each posting belongs to exactly one user. |
| **applications** | Who applied to which posting, and how far they got. Many users ↔ many postings. |
| **announcements** | Short notices from the admins, shown on the home page and on *News*. |
| **user_tokens** | One row per link we mailed (verify e-mail, reset password). Only the hash is kept. |

---

## 2. DBMS and settings

| | |
|---|---|
| DBMS | PostgreSQL 16 (`postgres:16-alpine` locally, Render PostgreSQL in production) |
| Access from the app | Sequelize ORM (`pg` driver) |
| Where the settings live | `.env` locally (never committed), environment variables on the server — keys in `.env.example` |
| Connection | `DATABASE_URL` (+ `DB_SSL=true`) on a platform, or `DB_HOST` `DB_PORT` `DB_NAME` `DB_USER` `DB_PASSWORD` |
| Data folder | Docker **named volume** `alumni_db_data` → survives `docker compose down`, dies with `down -v` |
| Naming | `snake_case`, plural table names, `created_at` / `updated_at` on every table |

---

## 3. Users and roles

### 3.1 Who uses the system

| Actor | How they get there | What they come for |
|---|---|---|
| **Guest** | not logged in | read open jobs and news, sign up, log in, reset a password |
| **Graduate** | signs up on `/register`, confirms the e-mail | keep a profile, post jobs, apply, follow their applications, review applicants of their own postings |
| **Admin** | `ADMIN_EMAIL` on first start, or promoted by another admin | everything a graduate can do, plus: manage members and roles, write announcements, send the test e-mail |

There are exactly two stored roles, `graduate` and `admin` (CHECK constraint). *Guest* is not a
row, it is the absence of a valid token.

### 3.2 Who may do what

The single source for these rules in code is [`src/policies/index.js`](src/policies/index.js).
Routes refuse in this order: **401** (who are you?) → **403** (you may not) → **400** (your input is wrong).

| Action | Guest | Graduate | Admin |
|---|:---:|:---:|:---:|
| Read open jobs, news, home, about | ✓ | ✓ | ✓ |
| Sign up (always as `graduate`) | ✓ | — | ✓ (may create an admin) |
| See the member directory and profiles | — | ✓ | ✓ |
| Edit a profile | — | own | any |
| Change a role | — | — | any, **except their own** (the last admin cannot lock everyone out) |
| Delete a member | — | — | ✓ |
| Post a job | — | as themselves | for anyone |
| Edit / close / delete a job | — | own postings | any |
| Apply to a job | — | open postings of others, once | — |
| Withdraw an application | — | own | any |
| See applicants and move their status | — | applicants of own postings | any |
| Write / edit / delete announcements | — | — | ✓ |
| Admin panel, test e-mail | — | — | ✓ |

### 3.3 How a user proves who they are

```
client ── e-mail + password ──▶ server          POST /api/login   (or the /login form)
client ◀──────── token ──────── server          a JWT, signed with JWT_SECRET
client ── request + token ────▶ server          Authorization: Bearer <token>   (or HttpOnly cookie)
client ◀────── response ─────── server          the user is loaded from the database by the id in the token
```

- Passwords are stored as **bcrypt** hashes (`password_hash`), never in plain text and never in a response.
- The token holds the user id, the role and a fingerprint of the current password hash. **Changing
  the password logs out every device** — older tokens no longer match.
- The browser keeps the token in the `nexgraduate_session` cookie: `HttpOnly`, `SameSite=Lax`, `Secure` on HTTPS.
  Every form carries a CSRF token.
- Login is refused until the e-mail address is confirmed (link in the welcome mail, valid 24 h).

---

## 4. Tables

### 4.1 `users`

| Column | Type | Null | Key / rule |
|---|---|---|---|
| `id` | SERIAL | no | **PK** |
| `name` | VARCHAR(120) | no | required, max 120 |
| `email` | VARCHAR(160) | no | **UNIQUE** (stored lower-case) — the same e-mail twice answers **409** |
| `password_hash` | VARCHAR(100) | yes | bcrypt; empty for rows created before week 10 until they reset |
| `role` | VARCHAR(20) + CHECK | no | `graduate` \| `admin`, default `graduate` |
| `email_verified_at` | TIMESTAMP | yes | NULL until the verification link is opened |
| `is_alumni` | BOOLEAN | no | default `false` |
| `graduation_year` | INTEGER | yes | optional; 1950 … this year + 6 |
| `department` | VARCHAR(120) | yes | max 120 |
| `created_at` / `updated_at` | TIMESTAMP | no | |

Indexes: `email` (unique), `is_alumni`, `role`.

### 4.2 `job_postings`

| Column | Type | Null | Key / rule |
|---|---|---|---|
| `id` | SERIAL | no | **PK** |
| `user_id` | INTEGER | no | **FK → users.id**, `ON DELETE RESTRICT`, `ON UPDATE CASCADE` |
| `title` | VARCHAR(160) | no | **required, max 120 characters** |
| `company` | VARCHAR(160) | no | **required** |
| `location` | VARCHAR(120) | yes | the city — **optional** |
| `description` | TEXT | yes | **optional**, max 5000 |
| `is_open` | BOOLEAN | no | default `true`; closed postings take no new applications |
| `created_at` / `updated_at` | TIMESTAMP | no | |

Index: `user_id` (every nested route `/api/users/:id/jobs` reads by it).

### 4.3 `applications` (join table)

| Column | Type | Null | Key / rule |
|---|---|---|---|
| `id` | SERIAL | no | **PK** |
| `user_id` | INTEGER | no | **FK → users.id**, `ON DELETE CASCADE` |
| `job_posting_id` | INTEGER | no | **FK → job_postings.id**, `ON DELETE CASCADE` |
| `status` | VARCHAR(20) + CHECK | no | `applied` → `interview` → `offer` \| `rejected`; default `applied` |
| `created_at` / `updated_at` | TIMESTAMP | no | |

**UNIQUE (`user_id`, `job_posting_id`)** → nobody applies to the same posting twice (**409**).

> A posting would need an unknown number of applicant columns, and a user an unknown number of
> posting columns. One row per *pair* is the only shape that fits.

### 4.4 `announcements`

| Column | Type | Null | Key / rule |
|---|---|---|---|
| `id` | SERIAL | no | **PK** |
| `title` | VARCHAR(160) | no | required, max 160 |
| `body` | TEXT | no | required |
| `is_published` | BOOLEAN | no | default `true`; drafts are visible to admins only |
| `created_at` / `updated_at` | TIMESTAMP | no | |

### 4.5 `user_tokens`

| Column | Type | Null | Key / rule |
|---|---|---|---|
| `id` | SERIAL | no | **PK** |
| `user_id` | INTEGER | no | **FK → users.id**, `ON DELETE CASCADE` |
| `purpose` | VARCHAR(20) + CHECK | no | `verify_email` \| `reset_password` |
| `token_hash` | VARCHAR(64) | no | **UNIQUE**; SHA-256 of the token — a leaked database leaks no working link |
| `expires_at` | TIMESTAMP | no | verify: 24 h · reset: 30 min |
| `used_at` | TIMESTAMP | yes | single use: set when the link is opened |
| `created_at` / `updated_at` | TIMESTAMP | no | |

Index: (`user_id`, `purpose`). A new link of the same purpose cancels the older ones.

---

## 5. Relations

```
users 1 ──────< job_postings                     one-to-many   (job_postings.user_id)
users >──── applications ────< job_postings      many-to-many  (through the join table)
users 1 ──────< user_tokens                      one-to-many
announcements                                     stands alone
```

`GET /api/users/:id` returns the user **with a `jobs` array inside** — a **LEFT JOIN**, so a user
without postings still comes back, with `"jobs": []`.

### The delete rule

| Deleting | Rule | Why |
|---|---|---|
| a **user** who has postings | **RESTRICT** → 409 until the postings are gone | Deleting someone's job ads as a side effect is a surprise. Make the admin decide. |
| a **user**'s applications and tokens | **CASCADE** | They only exist as links to the person. |
| a **job posting** | its applications **CASCADE** | The link dies with the thing it points to. |

---

## 6. Input rules (validation)

Written once in [`src/validation/rules.js`](src/validation/rules.js). The API answers **400** with every
broken field at once; the pages re-render the form with the message under each field.
Wrong *types* (a number for a title, a list for a company) are refused, not converted.

```json
{ "error": "validation failed", "fields": { "title": "title must be 120 characters or fewer", "company": "company is required" } }
```

| Entity | Field | Rule |
|---|---|---|
| **JobPosting** | `title` | **required**, text, **max 120 characters** |
| | `company` | **required**, text, max 160 |
| | `city` (`location`) | optional, text, max 120 |
| | `description` | optional, text, max 5000 |
| | `isOpen` | optional, true / false |
| **User** | `name` | required, text, max 120 |
| | `email` | required, valid address, max 160, unique |
| | `password` | sign-up / reset: required, 8 – 72 characters |
| | `graduationYear` | optional; a year between 1950 and this year + 6 |
| | `department` | optional, max 120 |
| | `role` | `graduate` \| `admin`; only an admin may set it |
| **Application** | `status` | one of `applied`, `interview`, `offer`, `rejected` |
| **Announcement** | `title` | required, max 160 |
| | `body` | required |
| **Login** | `email`, `password` | both required |

Ids in the path are checked too: `/api/jobs/abc` is a **404 with a reason**, not a database error.

---

## 7. Middleware — the rules every request passes

Order matters; it is fixed in [`src/app.js`](src/app.js):

| # | Middleware | File | What it does |
|---|---|---|---|
| 1 | Security headers | `helmet` | CSP, no `X-Powered-By`, `nosniff`, HSTS on HTTPS |
| 2 | **Logger** | `src/middleware/logger.js` | one line per request on the terminal |
| 3 | Parsers | `express.json`, `urlencoded`, `cookie-parser`, `method-override` | broken JSON → **400**, not 500 |
| 4 | Static files | `express.static` | `/style.css`, `/app.js`, `/favicon.svg` |
| 5 | Swagger UI | `/api/swagger` | |
| 6 | **Auth** | `src/middleware/auth.js` | reads the token, sets `req.user`; `requireUser` → 401, `requireRole('admin')` → 403 |
| 7 | CSRF + flash | `src/middleware/csrf.js`, `flash.js` | pages only |
| 8 | Rate limits | `src/middleware/rateLimits.js` | login, sign-up, mail links → **429** |
| 9 | Validation | `src/middleware/validate.js` | the rules of §6 → **400** |
| 10 | Routes → controllers | `src/routes/*.js` | |
| 11 | **404 guardian** | `errors.js → notFound` | nothing matched → **404** with a reason |
| 12 | **5xx guardian** | `errors.js → errorHandler` | known errors keep their status; anything else is **500** with a neutral message |

**Logger format** — time, method, route, status, duration:

```
10:20:30 | POST   | /api/users/1/jobs                        | 201 | 18ms
10:20:31 | GET    | /api/nope                                | 404 | 1ms
```

Tokens and passwords in a query string are masked (`?token=***`).

**404 guardian** — the API gets `{ "error": "not found", "reason": "no route for GET /api/nope" }`;
a browser gets the generic 404 page with links back.

**5xx guardian** — the client never sees a stack trace or an SQL message:
`{ "error": "internal error" }`. The full error with its stack is appended to
**`logs/error.log`** (not committed).

---

## 8. Migrations in this repository

| Order | File | What it does |
|---|---|---|
| 1 | `20261001000100-create-users.js` | `users` |
| 2 | `20261001000200-create-announcements.js` | `announcements` |
| 3 | `20261015000100-create-job-postings.js` | `job_postings` + FK (RESTRICT) |
| 4 | `20261015000200-create-applications.js` | `applications` + two FKs + unique pair + status CHECK |
| 5 | `20261126000100-add-auth-to-users.js` | week 10: `password_hash`, `role` + CHECK + index |
| 6 | `20261204000100-email-verification-and-tokens.js` | week 11: `email_verified_at`, `user_tokens` |

The server runs pending migrations on start (same `SequelizeMeta` table as `sequelize-cli`).
The demo seed runs only when `SEED_DEMO=true` **and** the users table is empty.

---

## 9. Volume (expected size)

| Table | Rows (expected) | Growth |
|---|---|---|
| `users` | ~2 000 | a few hundred per year |
| `job_postings` | ~5 000 | a few per user |
| `applications` | ~30 000 | the fastest-growing table |
| `announcements` | ~300 | slow |
| `user_tokens` | ~5 000 | short-lived rows |

Nothing here needs partitioning. The indexes above are enough.
