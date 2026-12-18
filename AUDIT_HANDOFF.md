# Affairz: independent audit handoff

Prepared 2026-12-18, **updated after the remediation sprint** (see `AUDIT_REMEDIATION_REPORT.md`, which lists what changed since the first handoff, and `POST_MVP_BACKLOG.md`). Read this with `AUDIT_TEST_RESULTS.md` (pass/fail detail, before and after). Everything here was checked against the code and a running build; where something is not implemented or not verified it says so.

**Read first: what is and is not ready.**

- The audit accounts and the test data exist **only in a local, throwaway audit database** that was built in the development container. They do **not** exist on the live Render deployment. The live site cannot be inspected with these accounts yet.
- The admin account can never be created over HTTP (by design: `/auth/register` always creates a STUDENT). Creating it needs a controlled database operation, which the build environment does not have for production.
- The remediation sprint changed the product code (16 findings; see the report). The remediated build is committed on `claude/admiring-wozniak-19rjx7` but **has not been deployed anywhere**; the live site still runs the pre-remediation build until you redeploy.
- Seeding test content into the live production database would show fake articles and questions to real students. So the recommended route is a separate audit stack on Render (`render.audit.yaml`, section 15), then run the two scripts below on it. Steps are in sections 3 and 15. Until that is done the live deployment is **not** ready for external inspection.
- No credentials appear in this repository. The generated passwords are written to `audit-credentials.local.md` (git-ignored, mode 0600) on the machine that runs `pnpm audit:accounts`.

## 1. Product and architecture overview

Affairz is a UPPCS (Uttar Pradesh PCS exam) preparation platform that links current affairs to previous-year questions (PYQs): students read short verified notes, see which exam questions the topic has been asked as, and practise.

- Monorepo (pnpm): `apps/api` (Node, Express 4, Prisma 6, Zod, Vitest), `apps/web` (React 18, Vite, TanStack Query, Tailwind, react-router), `prisma/` (schema, migrations, seed, audit scripts), `tools/` (Python toolkit: PDF extraction, AI drafting; offline, not deployed), `tests/` (e2e, audit), `docs/`.
- Database: PostgreSQL via Prisma. Auth: email + password, bcrypt, JWT bearer token kept in the browser (`localStorage` key `affairz_token`). Roles: `STUDENT`, `ADMIN`.
- Content pipeline: content is prepared offline by the toolkit (own-wording notes, AI-drafted questions marked `aiDrafted`), imported by an admin as an import batch, reviewed item by item, then published. Students only ever see items that are both VERIFIED and PUBLISHED.
- Hosting: Render (API web service, static web, managed Postgres), see `render.yaml` and `docs/DEPLOY.md`.

More: `docs/ARCHITECTURE.md`, `docs/DATABASE_DESIGN.md`, `docs/PRD_MVP.md`.

## 2. Deployment URLs

| What | URL | Notes |
|---|---|---|
| Live web (production) | https://affairz-web.onrender.com | Real users. Do **not** use for the audit. |
| Live API (production) | https://affairz-api.onrender.com/api/v1 (health: `/api/v1/health`) | Same. |
| Audit stack (to be created) | `https://affairz-audit-web.onrender.com`, `https://affairz-audit-api.onrender.com` | Names from `render.audit.yaml`; Render may append a suffix if taken. Not yet created: untested Blueprint. |
| Local audit build (used for every result) | web http://localhost:5174, API http://localhost:4100/api/v1 | Exists only in the dev container; gone when it is reclaimed. |

Render free-tier services sleep: the first request after idle can take about 50 seconds.

## 3. Audit access

| Role | Email | Name | Role in DB |
|---|---|---|---|
| Admin | affairz.audit.admin@gmail.com | Affairz Audit Administrator | ADMIN |
| Student | affairz.audit.student@gmail.com | Affairz Audit Student | STUDENT |

**Passwords are not in this document.** Each run of `pnpm audit:accounts` generates two random 22-character passwords, hashes them with bcrypt (cost 12) and writes them to `audit-credentials.local.md` at the repository root of the machine that ran it. Rotating: `pnpm audit:accounts -- --rotate` (only touches these two accounts). The script refuses to change the role of an existing account, never touches any other user, and refuses a remote database unless `AUDIT_CONFIRM_REMOTE=<db host>` is set.

How to get working accounts on an audit stack:

1. Create the audit stack (section 15) or point a shell at an audit database.
2. From a shell on the API service (Render Shell) or a trusted machine: 
   ```bash
   DATABASE_URL='<audit db url>' AUDIT_CONFIRM_REMOTE='<audit db host>' pnpm audit:accounts
   ```
   (`.env.audit` can hold `DATABASE_URL` instead.) Read the passwords from `audit-credentials.local.md` and send them to the auditor over a private channel.
3. Optional test data: 
   ```bash
   AUDIT_API_URL='https://<audit-api>/api/v1' pnpm audit:seed
   ```
   (it signs in as the two accounts through the real API; add `--real-pyqs=file1.json,file2.json` to import official PYQ import files you hold locally).
4. Optional daily editions (finding F15): `AUDIT_API_URL='https://<audit-api>/api/v1' pnpm audit:seed:editions` imports one synthetic edition per paper dated 2099-01-05, labelled `[AUDIT TEST] Synthetic edition. Not a real ... edition.`. It needs the sources named exactly `The Hindu` and `The Indian Express` to exist (the normal `pnpm db:seed` creates them).

Dashboards after login: admin `https://<web>/admin` (a single URL; sections are tabs); student `https://<web>/` (home dashboard). Signing in at `/login` as the admin account gives the same student app plus the Admin link.

## 4. Student routes (web)

| Route | Purpose | Auth |
|---|---|---|
| `/` | Home dashboard: greeting, streak, latest verified notes, shortcuts. The header has an English/Hindi switch on every page | public (personalised when signed in) |
| `/news`, `/news/:id` | Current-affairs list (search, filters) and article with key facts, "asked as" PYQs, practice questions | public |
| `/news/edition/:paper/:date` | Daily newspaper edition and brief (`the-hindu` or `the-indian-express`) | public; verified on the synthetic audit edition |
| `/pyqs`, `/pyqs/:id` | PYQ bank and question detail | public |
| `/pyqs/solve` | Solve flow (answer, feedback, explanation) | answer saving needs login |
| `/patterns` | Question-pattern analysis | public |
| `/practice` | Mixed practice session, attempts, stats | login |
| `/study` | Tabs: Flashcards, Quiz, Notes, My progress (flashcard progress saved on the device only) | login for progress |
| `/profile` | Profile, theme, stats, bookmarks | login |
| `/login`, `/signup` | Sign in / register (always creates a STUDENT) | public |

## 5. Admin routes and sections

Single route `/admin` (requires role ADMIN; the server enforces it, the UI only hides it). Tabs (tablist labelled "Admin sections"): Overview, News CMS, PYQ editor, Subjects & topics, Mapping desk, Sources, Review queue, Evaluation, Question drafts, Students.

## 6. Feature status
Status from the actual code and the audit runs after remediation ("verified" = exercised in the audit; see `AUDIT_TEST_RESULTS.md`).

| Feature | Status |
|---|---|
| Register / sign in / sign out, JWT sessions | Implemented, verified |
| Login and register rate limits (per account+IP on failures, per-IP ceiling, register budget); `/auth/me` not throttled | Implemented, verified (F6) |
| Role separation (admin API and UI); access-denied screen without admin requests | Implemented, verified (F7) |
| News list (two-column flow at 1280 px and up), search, filters, article detail | Implemented, verified (F10) |
| Article practice questions with answer check | Implemented, verified |
| PYQ bank, detail, solve with feedback and explanation; explanations only after an attempt (Mains model answer on the detail page) | Implemented, verified (F5) |
| Bookmarks, practice sessions, attempts, stats, progress, streak | Implemented, verified |
| Study: flashcards, quiz, notes (flashcard progress device-local, F13) | Implemented, verified |
| English/Hindi switch (device choice, account preference via `PATCH /auth/me`, `<html lang>`), Hindi for articles and PYQs with per-field English fallback | Implemented, verified (F3, F8) |
| Hindi for news practice questions, important facts, daily brief, Study and Practice chrome | **Not implemented** (no Hindi fields in the data model); English shown with a note |
| Dark / light theme (follows device setting) | Implemented, verified in screenshots |
| Admin: create / edit / verify / publish / archive article; republish | Implemented, verified (F1) |
| Admin: subject, topic and examination assignment in the CMS form, validated server side | Implemented, verified (F2) |
| Admin: labelled, validated forms; keyboard-operable tabs | Implemented (F9) |
| Admin: PYQ editor with optional per-paper marking scheme (never overwrites an official scheme without `changeScheme`) | Implemented, verified (F14) |
| Admin: subjects & topics, sources, mapping desk, import review (batch titles show uploader), judgements, evaluation runs | Implemented, verified |
| Admin: question drafts, students list and audit | Implemented, crawled |
| Daily newspaper editions: browse, brief, reveal of answers on request | Implemented, verified on a synthetic labelled edition (F15) |
| Email verification, password reset, payments, notifications | Not implemented |

## 7. Test data inventory (local audit database)

All test content is labelled: article headlines start with `[AUDIT TEST]`, sources start with `AUDIT TEST - `, the synthetic question paper is "AUDIT TEST Synthetic Practice Paper (NOT a real UPPCS paper)" under year 2099, every synthetic question says "(Synthetic audit question: not a real exam question.)", links go to `example.org/audit-test/`. Explainer facts are evergreen and checked; none is news presented as real reporting.

| Item | Count / content |
|---|---|
| Sources | 3 (one deactivated) |
| Subject + topic | 1 audit subject, 1 topic |
| Published articles (via approved import) | 7 evergreen explainers (Fundamental Duties, Basic Structure, MPC repo rate, Ramsar, Quit India, UP at a glance, Chandrayaan-3), several with Hindi fields |
| Articles by CMS state | draft, pending review, rejected, published, archived (one each) |
| Import batches | approved (A), pending (B: Governor, Monsoon, GST Council), mixed (C: placeholder summary that approval blocks, a duplicate to reject), plus rejected items |
| Synthetic PYQs | 4: 2 published, 1 pending, 1 rejected (labelled synthetic, never presented as real PYQs) |
| Daily editions | 2 synthetic editions (The Hindu, The Indian Express) dated 2099-01-05 via `pnpm audit:seed:editions`, 3 articles each, brief with snapshot, trap, Mains question and recall items |
| Real PYQs | only if you pass `--real-pyqs` with official import files you own; the seed never invents them |
| Mappings | 5 news to PYQ links |
| Relevance judgements | HIGH, MEDIUM, LOW, NOT_RELATED + 1 evaluation run |
| Student activity | about 14 attempts, 3 article bookmarks, 3 PYQ bookmarks |
| Question draft | 1 unpublished AI-style draft |
| Not seeded | flashcard history (device-local), real student data |

## 8. Workflow results
Summary (full tables in `AUDIT_TEST_RESULTS.md`): all 15 journeys pass (26 of 26 steps), 51 of 51 API security checks pass, the daily edition journey passes 9 of 9, the crawl covers 374 page loads with no overflow, page errors or failed requests, and the Playwright e2e suite passes 15 of 15. Before remediation the same suites gave 25 of 27 steps, 47 of 50 checks and an unrun e2e suite. Details of each fix: `AUDIT_REMEDIATION_REPORT.md`.

## 9. Known bugs and gaps
All 16 original findings (F1 to F16) are resolved, documented or verified; none is left open. **Remaining limitations** (details in `AUDIT_REMEDIATION_REPORT.md` section 7):

- L1: no Hindi for news practice questions, important facts, the daily brief and some Study/Practice chrome.
- L2: auth rate-limit counters are per API instance, in memory.
- L3: up to 12 undersized inline targets per page; no screen-reader or keyboard-only audit.
- L4: admin PYQ `PATCH` updates the paper only when examination, year and paper name are all sent.
- L5: the remediated build has not run on any hosted environment.

Prioritised future work: `POST_MVP_BACKLOG.md`.

## 10. API documentation

Base: `/api/v1`. JSON. Auth header `Authorization: Bearer <token>` (token from `POST /auth/login`). Malformed ids return 400 (admin and mutation routes) or 404 (public detail routes). PYQ responses never include explanations before an attempt (Mains model answers appear on `GET /pyqs/:id` only). Validation by Zod; errors are `{ "error": { ... } }` with 400/401/403/404/409/413/429 as appropriate.

Public / student:

- `GET /health`
- `POST /auth/register` (always STUDENT; 30 per hour per IP), `POST /auth/login` (failed attempts limited per IP+email and per IP), `GET /auth/me` (never throttled), `PATCH /auth/me` (only `{ "preferredLanguage": "EN" | "HI" }`)
- `GET /news` (list, filters), `/news/study`, `/news/quiz`, `/news/months`, `/news/days`, `/news/editions`, `/news/editions/:paper/:date`, `POST /news/editions/:id/reveal`, `GET /news/:id`, `/news/:id/related-pyqs`, `/news/:id/similar-pyqs`, `POST /news/practice/:questionId/check`
- `GET /pyqs`, `/pyqs/pattern`, `/pyqs/:id`
- `GET /practice/questions`, `POST /practice/check`, `POST /practice/attempts`, `GET /practice/next`, `/practice/attempts`, `/practice/stats`, `/practice/progress`, `/practice/session`, `/practice/years`, `POST /practice/ca-check`, `POST /practice/ca-attempts`
- `GET|POST|DELETE /bookmarks/:type/:id` (type `news` or `pyq`), `GET /bookmarks`
- `GET /catalog/examinations`, `/catalog/subjects`, `/catalog/topics`

Admin (all need role ADMIN):

- `/admin/news`: GET, POST, PATCH `/:id`, DELETE `/:id` (this is "archive"), POST `/:id/verify`, `/:id/publish`, `question-drafts`, `question-audit`, `practice-questions/bulk-delete`, DELETE `practice-questions/:id`; `/admin/news/:id/mappings` GET, POST, PATCH, DELETE
- `/admin/pyqs`: GET, POST, PATCH, DELETE, `/tags`, POST `/:id/verify`, `/:id/publish`
- `/admin/sources`, `/admin/subjects`, `/admin/topics` (create, update)
- `/admin/imports`: POST (create batch), GET, items, suggestions, `publish-approved`, `approve-all`, `items/:id/approve`, `items/:id/reject`
- `/admin/eval`: judgments (PUT, GET), export, runs
- `/admin/dashboard`, `/admin/students`, `/admin/students/:id/audit`

The authoritative source is `apps/api/src/routes/`. There is no generated OpenAPI file (not implemented).

## 11. Database schema overview

Prisma schema: `prisma/schema.prisma`; narrative in `docs/DATABASE_DESIGN.md`. Main groups:

- Identity: `User` (role, preferredLanguage).
- Taxonomy: `Examination`, `Subject`, `SubjectExamination`, `Topic`.
- Current affairs: `CurrentAffair` (headline/summary/content in EN and HI, verification and publication status, source), `NewsPracticeQuestion`, join tables to subject/topic/examination, `DailyEdition`, `Source`.
- PYQs: `PYQPaper`, `PYQQuestion`, `QuestionOption`, `NewsPYQMapping` (link with relevance and reviewer).
- Student: `UserBookmark`, `CurrentAffairBookmark`, `QuestionAttempt`, `NewsQuestionAttempt`.
- Import and evaluation: `ImportBatch`, `ImportItem` (pending/approved/rejected), `EvalJudgment`, `EvalRun`, `EvalMiss`.
- Enums include `UserRole`, `VerificationStatus`, `PublicationStatus`, `QuestionFormat`, `ImportItemStatus`, `JudgmentLabel`.

## 12. Environment and deployment overview

- Required env (API): `DATABASE_URL`, `JWT_SECRET`, `WEB_ORIGINS` (CORS allow-list), `API_PORT`/`PORT`; optional AI keys are only for the offline toolkit. Web: `VITE_API_URL`. Never commit these; `.env*` is ignored. See `.env.example`, `docs/DEPLOY.md`, `render.yaml`.
- Local run: `pnpm install`, `pnpm db:migrate`, `pnpm db:seed`, `pnpm dev`.
- Checks: `pnpm typecheck`, `pnpm lint`, `pnpm test` (API 134, web 71 tests passed at audit time).
- The audit scripts (`prisma/audit/*`, `tests/audit/*`) are new and additive; they change no product code.

## 13. Security considerations
Verified (S01 to S49b, 51 checks): all admin endpoints return 401 without a token and 403 for a student; admin can never be created through `/auth/register`; JWT forgery, tampering and `alg=none` are rejected; no account enumeration on login; unpublished, unverified and archived articles and PYQs return 404 to the public; correct option ids, explanations (before an attempt), source text, reviewer and AI-draft metadata are not in student responses; students cannot read each other's attempts or bookmarks; malformed ids return 400/404, never 500; oversized body 413, invalid JSON 400; helmet headers present; CORS is not echoed to unknown origins; no stack traces or database text; `.env` and config files are not served; failed-login rate limiting works without throttling `/auth/me`; `PATCH /auth/me` accepts only `preferredLanguage` (no role change possible).

Not assessed: dependency vulnerability scan, penetration testing, hosting-account secrets management, backups and restore, privacy-law data requests, token storage in `localStorage` (XSS exposure is a design trade-off), absence of password reset and email verification, multi-instance rate limiting (L2).

## 14. Planned or not implemented
Hindi for news practice questions and the daily brief; password reset and email verification; payments; push notifications; OpenAPI docs; server-side flashcard progress; student-facing "AI-assisted" label; second-reviewer workflow for AI-drafted questions; spaced revision; real-DOM web tests. Treat any of these as absent when auditing. See `POST_MVP_BACKLOG.md`.

## 15. Safe reset and cleanup

Local or audit database only. Scripts refuse a local database whose name does not contain "audit", and refuse any remote database without `AUDIT_CONFIRM_REMOTE=<host>`.

| Goal | Command |
|---|---|
| Create or keep the two accounts | `pnpm audit:accounts` |
| Rotate their passwords | `pnpm audit:accounts -- --rotate` |
| Seed test data | `pnpm audit:seed` (refuses if `[AUDIT TEST]` articles already exist), then `pnpm audit:seed:editions` |
| Clear student attempts and bookmarks, delete marked test content | `pnpm audit:reset` |
| Also delete the two accounts | `pnpm audit:reset -- --accounts` |
| Clean slate (recommended) | drop and recreate the audit database, `pnpm db:migrate`, `pnpm audit:accounts`, `pnpm audit:seed` |

`audit:reset` deletes only rows carrying the audit markers or created by the audit admin. Official PYQs imported with `--real-pyqs` are not removed by it (their import batches are); rebuild the database for a clean slate.

Isolated Render stack: `render.audit.yaml` defines a separate database `affairz_audit`, API and web service. It is **untested**; review it, create it as a new Blueprint, then run the account and seed steps above on it. Delete the three services and the database when the audit ends. **Do not run the seed against the production database**: test articles and a year-2099 question paper would appear to real students.

Local files that must stay local: `audit-credentials.local.md`, `.env.audit`, `audit-output/` (full screenshots, about 38 MB, regenerate with `tests/audit/crawl.cjs`). A curated set is committed in `docs/audit/screenshots/`.

## 16. Reproducing the audit

```bash
# with the audit API on :4100 and web on :5174 (see render.audit.yaml / .env.audit)
node tests/audit/workflows.cjs     # 15 journeys through the UI
node tests/audit/security.cjs      # 51 API security checks
node tests/audit/editions.cjs      # daily edition journey (needs pnpm audit:seed:editions)
AUDIT_LANG=hi AUDIT_RUN=390:light node tests/audit/crawl.cjs   # Hindi crawl
pnpm exec playwright test          # e2e (add -c playwright.local.config.ts if you need a local Chromium path)
AUDIT_RUN=390:light node tests/audit/crawl.cjs   # one viewport; restart the API between runs (auth rate limit)
```

Results are written to `audit-output/` (git-ignored).
