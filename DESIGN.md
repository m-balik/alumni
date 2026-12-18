# DESIGN.md — NexGraduate design system

The visual rules of NexGraduate, written so that a person **or an AI agent** can build a new page
that looks like it always belonged. The structure follows the `DESIGN.md` format collected in
[VoltAgent/awesome-design-md](https://github.com/VoltAgent/awesome-design-md); the brand behind
it is in [brand.md](brand.md). Every value below exists once, as a CSS custom property in
[`src/public/style.css`](src/public/style.css) — pages never use raw colours or sizes.

| Before (week 08) | After (week 09) |
|---|---|
| ![before](docs/design/before-home.png) | ![after](docs/design/after-home.png) |

---

## 1. Visual theme and atmosphere

**Editorial, warm, calm.** A university notice board crossed with a well-made job board:
paper-coloured background, near-black ink, one deep teal for every action, a touch of diploma
gold. Big serif headlines, quiet sans-serif text, generous white space, thin borders instead of
heavy shadows. It should feel like a printed department bulletin that happens to be interactive —
not like a dark developer dashboard.

Keywords: *paper · ink · teal · gold · serif headline · calm · trustworthy · readable*.

## 2. Colour palette and roles

| Token | Hex | Role |
|---|---|---|
| `--paper` | `#F7F5F0` | page background |
| `--surface` | `#FFFFFF` | cards, forms, tables, header |
| `--surface-sunk` | `#EFECE4` | alternate bands, table head, sunken areas |
| `--ink` | `#17202A` | headings and body text (15.1 : 1 on paper) |
| `--ink-soft` | `#4A5562` | secondary text (7.0 : 1) |
| `--ink-faint` | `#5F6B78` | meta text, hints (5.0 : 1) — the lightest text colour allowed |
| `--line` / `--line-strong` | `#E1DDD3` / `#C9C3B5` | borders, dividers / input borders |
| `--action` | `#0F5257` | primary buttons, links, current nav item (8.2 : 1) |
| `--action-hover` | `#0B3F43` | hover / pressed |
| `--action-tint` | `#E3EFEE` | selected rows, avatar background, info alert |
| `--accent` | `#C8892B` | eyebrow line, step numbers, small highlights — **never text on white** (3.0 : 1) |
| `--accent-ink` / `--accent-tint` | `#7A4E0E` / `#F8EDD9` | admin / interview badge |
| `--danger` / `--danger-tint` | `#B42318` / `#FDECEA` | errors, destructive buttons, rejected |
| `--success` / `--success-tint` | `#1D6B3A` / `#E5F3EA` | success alert, open / offer badge |
| `--focus` | `#2563EB` | the focus ring, everywhere |

Status colours always come **with a word** (`Open`, `Interview`, `Rejected`) — never colour alone.

## 3. Typography

| Role | Font | Size token | Weight | Notes |
|---|---|---|---|---|
| Hero headline | Fraunces | `--text-hero` `clamp(2.25rem, 5vw, 3.5rem)` | 600 | line-height 1.1, letter-spacing −0.02em |
| Page title (h1) | Fraunces | `--text-3xl` 2.5rem | 600 | one per page |
| Section (h2) | Fraunces | `--text-2xl` 1.75rem | 600 | |
| Card title (h3) | Inter | `--text-lg` 1.125rem | 600 | |
| Body | Inter | `--text-base` 1rem | 400 | line-height 1.6, max ~70 characters per line |
| Meta, hints, table | Inter | `--text-sm` 0.875rem | 400 / 500 | |
| Badges, eyebrow | Inter | `--text-xs` 0.75rem | 600 | uppercase, letter-spacing +0.06em |

Fonts load from Google Fonts with `display=swap`; the fallbacks are Georgia (serif) and
`system-ui` (sans), so the page is readable before the fonts arrive.

## 4. Components

| Component | Class | Rules |
|---|---|---|
| Header | `.site-header` `.brand` `.nav` | white, sticky, 1px bottom line. Nav is built from the **role** (guest / graduate / admin); the current page has `aria-current="page"` and a teal underline |
| Button | `.btn` + `.btn-secondary` `.btn-ghost` `.btn-danger`, sizes `.btn-sm` `.btn-lg` `.btn-block` | teal fill, white text, `--radius-sm`, min height 40px (44px `lg`). One primary button per view |
| Hero | `.hero` `.hero-grid` `.eyebrow` `.lead` `.stat-panel` | text left, live numbers right (members, open roles, applications) |
| Steps | `.steps` `.step` | numbered with a gold counter |
| Card | `.card` | white, 1px `--line`, `--radius`, `--shadow-1`; padding `--s-5` |
| Job card | `.job-card` | company eyebrow, title, meta row (city · date · applicants), status badge; whole card is the link; hover lifts with `--shadow-2` |
| List | `.list` `.list-title` `.list-meta` | divided rows for people, applications, news |
| Avatar | `.avatar` `.avatar-sm` `.avatar-lg` | initials on `--action-tint`; no photos |
| Badge | `.badge-open` `-closed` `-applied` `-interview` `-offer` `-rejected` `-admin` `-alumni` `-draft` | pill, uppercase, tinted background + dark text |
| Table | `.table-wrap` `table` | sunk header, horizontal scroll on small screens |
| Form | `.form-card` `.field` `.hint` `.field-error` `.optional` | label above input; hint below; error replaces nothing — it is added under the field with `aria-describedby`; a broken field gets a red border |
| Alert | `.alert-success` `-error` `-info` in `.flash-wrap` | one sentence, `role="status"` / `role="alert"` |
| Empty state | `.empty` | one honest sentence + the next action |
| Error page | `.error-page` `.error-code` | big serif status code, a human sentence, two ways back |
| Footer | `.site-footer` | product links, API docs link, health link |

## 5. Layout

- Content width `--width` **1120px**; reading pages `--width-narrow` 720px; forms `--width-form` 460px.
- Spacing comes only from the 4px scale `--s-1` … `--s-8` (4, 8, 12, 16, 24, 32, 48, 72 px).
- Grids: `.grid-2/3/4` for cards, `.layout-aside` (content + 320px side column) for detail pages.
- Every page starts with `.page-head`: breadcrumb (when nested), h1, one line of context, actions on the right.

### Page by page

| Page | Layout |
|---|---|
| `/` home | hero with live stats → latest open roles (job cards) → how it works (3 steps) → department news |
| `/jobs` | page head + search/filter bar → grid of job cards → empty state |
| `/jobs/:id` | layout-aside: description and facts left; apply / withdraw or edit card right; applicants table for the owner |
| `/users` | search → list with avatar, department, graduation year, alumni badge |
| `/users/:id` | profile header with large avatar → facts → their postings → "Post a role" form on your own profile |
| `/dashboard` | greeting → my applications with status badges → my postings with applicant counts |
| `/announcements` | narrow reading column, newest first; admins see drafts and edit buttons |
| `/login` `/register` `/forgot-password` `/reset-password` | centred form card, one primary button, links to the other auth pages |
| `/admin` | stats → members table with role switch → outside services status → test e-mail form |
| 404 / errors | `.error-page` |

## 6. Depth and elevation

Flat by default. Two shadows only: `--shadow-1` (resting card) and `--shadow-2` (hover, menus).
Hierarchy is made with **space, borders and type size**, not with stacked shadows or gradients.
Radii: `--radius-sm` 6px (inputs, buttons), `--radius` 10px (cards), `--radius-lg` 16px (hero panel), pill for badges.

## 7. Do's and don'ts

| Do | Don't |
|---|---|
| use tokens (`var(--action)`) | write a hex value outside `:root` |
| one primary button per view | three teal buttons side by side |
| say the status in words | rely on a colour dot |
| show the next step in empty states | leave a blank page |
| keep forms in one column | put labels inside inputs as placeholders |
| confirm destructive actions (`data-confirm`) | delete on one click |
| keep inline JavaScript out (CSP) | use `onclick=""` |

## 8. Responsive behaviour

| Breakpoint | Change |
|---|---|
| > 900px | full nav, hero in two columns, 3–4 column grids |
| ≤ 900px | hero and `.layout-aside` stack; grids drop to 2 columns |
| ≤ 600px | nav wraps under the logo; grids are 1 column; tables scroll horizontally; buttons become full width in forms |
| `prefers-reduced-motion` | transitions off |

Touch targets are at least 40 × 40 px. The page works without JavaScript; `app.js` only adds
the confirmation dialog.

## 9. Accessibility checklist

- Skip link to `#main`; landmarks `header` / `nav` / `main` / `footer`.
- Visible 3px focus ring in `--focus` on every control (`:focus-visible`).
- Form errors are linked to their input (`aria-invalid`, `aria-describedby`).
- Contrast: every text pair above is ≥ 4.5 : 1.
- `lang="en"`, one `h1` per page, descriptive link text.

## 10. Agent prompt guide

> Build the page with the NexGraduate design system: warm paper background `#F7F5F0`, white cards with
> a 1px `#E1DDD3` border and 10px radius, ink text `#17202A`, a single teal `#0F5257` primary
> button, Fraunces 600 for h1/h2 and Inter for everything else, spacing on a 4px scale, status
> shown as uppercase pill badges with words. Use only the classes listed in DESIGN.md §4 and the
> CSS variables in `:root`. No inline styles, no inline scripts, no new colours.

---

### How this design was made

1. On a temporary branch (`design/homepage`) the home page was designed first, then merged back to `main`.
2. brand.md was written (who we are, voice, colours), then this file (how it looks).
3. Every page was redesigned one by one with the components above, replacing the earlier
   dark clone of another product's design system.

References that shaped it are listed with what we took from each in
[docs/design/references.md](docs/design/references.md).
