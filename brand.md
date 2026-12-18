# brand.md — NexGraduate

> **NexGraduate** is the alumni and career network of a university department. It connects the people
> who are still studying with the people who graduated before them, and turns those connections
> into job postings, applications and offers.

This file answers *who we are and how we sound*. How it looks on screen — tokens, components,
page layouts — is in [DESIGN.md](DESIGN.md).

---

## 1. Identity

| | |
|---|---|
| **Name** | NexGraduate — always written as one word with a capital N and G (never NEXGRADUATE, never "Nex Graduate", never "NexGraduate App") |
| **Why the name** | *nexus* (Latin: link, meeting point) + *graduate*: the place where students and graduates meet. Also reads as "next graduate" — the student who is next. |
| **Descriptor** | Alumni & Career Network |
| **Tagline** | *Where graduates open doors.* |
| **One-line pitch** | The alumni network that turns a degree into a first job — and a career into a way to give back. |
| **Category** | Professional network · careers · higher education |
| **Keywords** | alumni network, graduate jobs, career network, university alumni, job postings, mentoring, Istanbul University MIS |

## 2. Who it is for

| Audience | What they need from NexGraduate | What they fear |
|---|---|---|
| **Final-year students and new graduates** | a real job from someone who sat in the same classroom | sending CVs into a void |
| **Graduates in industry** | a quick way to hire people they can trust, and to give back | another noisy social network |
| **The department (admins)** | a living list of where its graduates are, and a channel to reach them | stale spreadsheets |

## 3. Promise and proof

| Promise | How the product keeps it |
|---|---|
| **Trust** — every member is a real person | e-mail verification before the first login; postings carry the poster's name |
| **Clarity** — you always know where you stand | every application shows its status: applied → interview → offer / rejected |
| **Respect** — your data is yours | passwords are hashed, links expire, a password change logs out every device |
| **Calm** — no feed, no likes, no noise | only jobs, people and short news |

## 4. Personality

| We are | We are not |
|---|---|
| **Warm** — like a senior who remembers being new | chummy, slangy, full of emoji |
| **Precise** — exact dates, exact statuses | vague ("something went wrong!") |
| **Confident and quiet** — the product does the talking | loud, salesy, full of exclamation marks |
| **Academic roots, industry present** | a school assignment, or a corporate HR portal |

## 5. Voice and copy rules

- **Headlines** say what the page is for, in plain words: *"Your first job often comes from someone who sat in the same classroom."*
- **Buttons** are verbs, one to three words: *Post a job*, *Apply*, *Save changes*, *Send test e-mail*.
- **Labels** are nouns: *Job postings*, *Members*, *News*. No questions as labels.
- **Errors** say what is wrong and how to fix it: *"Title must be 120 characters or fewer."*
- **Empty states** are one honest sentence and the next step: *"No postings yet. Post the first one."*
- **Never** write: "tracking system", "school project", "week N", "Oops!", "Click here".
- Dates read like a person writes them: *18 Dec 2026*. Numbers are numerals: *3 applicants*.
- English in the interface; names keep their Turkish letters (*Ayşe Yılmaz*, *İstanbul*).

## 6. Visual identity in short

| Element | Decision | Why |
|---|---|---|
| **Primary colour** | Bosphorus teal `#0F5257` | serious, calm, trustworthy; strong contrast on paper (8.2 : 1) |
| **Accent** | Diploma gold `#C8892B` | the graduation moment; used sparingly for highlights, never for text on white |
| **Background** | Paper `#F7F5F0` | warm, editorial, easy on the eyes; not a cold white SaaS screen |
| **Ink** | `#17202A` | near-black, softer than pure black |
| **Display type** | *Fraunces* 600 | a modern serif — academic heritage |
| **Text type** | *Inter* 400–700 | neutral, very legible at small sizes, full Turkish character set |
| **Logo** | a teal rounded square with a paper-coloured **N**, followed by the word *NexGraduate* | readable at 16 px (favicon) and at 200 px |

```
 ┌───┐
 │ N │  NexGraduate
 └───┘
```

Logo rules: keep at least the height of the mark as clear space; do not stretch, recolour,
outline or put the mark on a photo. On dark backgrounds the square becomes paper and the N teal.

## 7. Imagery and iconography

- No stock photos of handshakes. People are shown through their **initials avatar** and their real work.
- Icons are simple line icons, inline SVG, `currentColor`, never decorative only.
- Illustrations, if any, are flat shapes in the palette above.

## 8. Accessibility is part of the brand

- Text contrast is **WCAG 2.2 AA** at minimum; the main pairs are AAA.
- Every interactive element has a visible focus ring (`#2563EB`).
- Colour is never the only signal: statuses have words, errors have text.
- Motion is minimal and switched off for `prefers-reduced-motion`.

## 9. References

The way this file is written — identity, audience, promise, voice, visual summary — follows the
brand documents collected on [styles.refero.design](https://styles.refero.design) and the
`DESIGN.md` files of [VoltAgent/awesome-design-md](https://github.com/VoltAgent/awesome-design-md).
Details and what we took from each reference: [docs/design/references.md](docs/design/references.md).
