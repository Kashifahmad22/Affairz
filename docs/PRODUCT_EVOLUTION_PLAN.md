# Affairz product evolution: design system, UX architecture and phased plan

Date: 2026-12-20. Status: **PLAN ONLY, for owner review. No application code, schema, API contract or configuration has been changed.**
Scope guardrails: English-only student UI; Hindi database fields, admin Hindi inputs and translation infrastructure stay. No Render access, no production changes. Audit environment cleanup is owner-managed and outside this plan.
Branch: all work continues on `claude/admiring-wozniak-19rjx7` (this environment only permits pushes there; it is a feature branch, not `feature/initial-foundation`). No PR is opened until you ask.

How this was produced: I read the web app shell, tokens, routes, main pages, admin shell, the Prisma schema, the admin/practice API modules, `docs/DESIGN.md`, `POST_MVP_BACKLOG.md`, and the audit reports. Claims below are marked **Verified** (seen in code) or **Inferred** (needs a check before building). Nothing here has been run, built or measured visually in this pass.

---

## 1. Current-state assessment

### 1.1 Stack and structure (Verified)
- Monorepo (pnpm): `apps/web` (React 18, Vite, Tailwind 3, React Router 7, TanStack Query 5), `apps/api` (Express, Prisma 6, Zod, JWT), `prisma/schema.prisma` (Postgres, 23 models), `tools/` (Python importers/copycheck), Render for hosting.
- Web: 74 files, ~3,460 lines, but many files are very dense (whole routes table and providers on one line in `main.tsx`; long one-line components). Only 12 page files and 14 components. No UI primitives folder.
- Tests: API suites (161 tests), web (94 tests, mostly pure-function; `renderToStaticMarkup` only, **no DOM test environment**), 6 Playwright e2e tests, 4 audit scripts in `tests/audit/`.
- Student routes: `/`, `/news`, `/news/:id`, `/news/edition/:paper/:date`, `/pyqs`, `/pyqs/:id`, `/pyqs/solve`, `/patterns`, `/practice`, `/study`, `/profile`, `/login`, `/signup`. Admin is one route, `/admin`, with 10 tabs.

### 1.2 What already works well (keep)
- A real design idea exists: "exam stationery" (ink, paper, pen blue, highlighter yellow, answer-sheet bubbles). Tokens are CSS variables, themes are token-driven, controls have 44px targets, skip link, visible focus ring, reduced-motion handling, safe-area padding, skeleton loaders, sensible motion (`docs/DESIGN.md`).
- The learning journey is already encoded in the product: articles carry `importantFacts`, `NewsPYQMapping` links articles to PYQs, `NewsPracticeQuestion` and PYQ practice exist, Study has flashcards and a quiz, `/practice/progress` returns streaks, daily activity, per-subject tallies.
- Server-side safeguards (audited): answers revealed only after an attempt, drafts hidden, role re-read from the database on each request.

### 1.3 Gaps against your brief (Verified unless marked)
| # | Finding | Evidence |
|---|---|---|
| G1 | **Dark theme follows the device by default.** You asked for light as the default. | `lib/theme.ts` default `'system'`; `index.css` `prefers-color-scheme` block |
| G2 | The Tailwind palette is **re-mapped to different values** (`slate`, `red`, `amber`, `green`, `emerald` are CSS variables, not the Tailwind colours). Two naming systems (semantic `ink/pen/mark` and remapped Tailwind names) coexist. | `tailwind.config.js` |
| G3 | **No component library**: buttons, cards, chips, fields exist only as CSS classes; no Dialog, Table, Tabs (one admin-only version), Badge, Toast, EmptyState, Pagination, Stat, Page header, Breadcrumb, Tooltip. | `components/` |
| G4 | **Fonts load from Google Fonts** at runtime (third-party request on every first visit; extra privacy and availability dependency). Body font Hind is chosen for Hindi coverage that the English-only UI does not need. | `index.html` |
| G5 | **Admin has no application shell.** It reuses the student header and a horizontally scrolling tab rail of 10 tabs; no persistent navigation, no breadcrumbs, no dense table pattern, no bulk actions. A header says "Admin / Content desk"; overview shows 7 counts and nothing else. | `Admin.tsx`, `dashboardRoutes.ts` |
| G6 | **Roles are only STUDENT and ADMIN.** The access-denied copy says "Editors only", but there is no editor role. Anyone who needs to review content must be a full admin. | `schema.prisma` `UserRole`; `Admin.tsx` |
| G7 | **No audit log, no activity events, no last-login, no sessions.** Admin and reviewer actions are only traceable through `reviewedById`/`reviewedAt` on content. | schema (Verified: no such models) |
| G8 | **Flashcard and study progress live in `localStorage`** only, so it is lost per device and invisible to analytics and to the dashboard. | `lib/study.ts`; backlog F13 |
| G9 | Student journey is built as parallel destinations (Home, News, PYQs, Practice, Study, Patterns). The link "article → important facts → PYQ it connects to → questions → revision" exists in data but the screens do not present it as one flow with a clear "next step". (Inferred from reading Dashboard/NewsDetail/Study; needs a click-through review before design.) | |
| G10 | Navigation: six items on desktop, five tabs on phones; **Patterns is hidden on mobile**. Profile is reached only via the avatar. | `Layout.tsx` |
| G11 | The front end has **no DOM-level tests**, so component refactors have weak regression protection. | `POST_MVP_BACKLOG.md` item 12 |
| G12 | Token and session stored in `localStorage` (7-day JWT). XSS impact is higher once admin analytics exist. Existing backlog item, not a regression. | `session.ts`, backlog item 15 |
| G13 | Accessibility: automated checks passed after remediation; **no assistive-technology pass** has been done. | backlog item 13 |
| G14 | Student `Language` state (`en`/`hi`) is still threaded through components and `i18n.ts` holds English and Hindi strings. No switch is shown. This is the infrastructure you want kept. | `main.tsx`, `i18n.ts` |

---

## 2. UX and design problems (what a student and an admin would feel)

Student
1. **"What should I do now?" is not answered on screen.** The dashboard shows content and the activity grid, but no single recommended next action tied to the learner's own data.
2. **Importance is not explained.** An article lists facts and PYQ links, but not "why this matters for UPPCS" in a consistent, scannable slot (exam-relevance, asked-as, expected format).
3. **Reading, facts and questions are separate trips.** Moving from an article to its facts to a related PYQ to a practice question takes several page changes and loses place.
4. **Revision is passive.** Flashcards are per-device; wrong answers are listed in history but not turned into a revision queue.
5. **Result screens are tallies, not diagnosis.** There is no "where did marks go: concept, silly mistake, skipped" view, no comparison with the student's own earlier attempts.
6. **Inconsistent density and rhythm** between pages because spacing and headings are written per page rather than from a layout component.
7. **Dark mode appears unrequested** to a student whose phone is in dark mode, which conflicts with the intended premium light brand.

Admin
8. **Ten tabs in a scroller** is a menu pretending to be a product. Reviewers cannot see queue size, age of oldest item or their own throughput without opening each tab.
9. **No operational view**: no "what changed today", no health, no activity, no who-did-what.
10. **One role** means editors, reviewers and analysts all hold full destructive powers.

---

## 3. Proposed design system ("Affairz Ink")

Principle: evolve the existing stationery identity into a disciplined system. Do not rewrite pages first. Build the system, then migrate screens onto it.

### 3.1 Identity
- Keep: ink navy text, pen blue as the one action colour, highlighter yellow as a rare "mark of importance" accent, answer-sheet bubbles for options. These are specific to exam prep and not borrowed from a brand.
- Add structure from enterprise systems (clarity of Fluent, density options of Amazon-style consoles) without copying their look: strong grid, calm neutrals, one accent, status colours used only for status.
- Remove: playful extras that do not serve learning (decide per screen: confetti-like pops are already limited; keep the correct-answer pop and optional chime).

### 3.2 Token architecture (three layers)
1. **Primitives** (private): neutral ramp (10 steps), blue ramp, yellow, green, red, amber. One source of truth in CSS variables.
2. **Semantic** (what code uses): `surface`, `surface-subtle`, `surface-raised`, `border`, `border-strong`, `text`, `text-muted`, `text-faint`, `accent`, `accent-hover`, `accent-soft`, `on-accent`, `highlight`, `success/danger/warning/info` each with `-soft`, `-text`. Existing `ink/pen/mark/line/edge` map to these via aliases so pages keep compiling during migration.
3. **Component tokens** only where needed (e.g., `table-row-hover`).
- Retire the remapped Tailwind palette (`slate`, `red`, `amber`, `green`, `emerald`) by replacing usages with semantic tokens in a codemod-sized, test-guarded pass.
- Contrast: every text/background pair in the semantic set documented and checked to WCAG AA (4.5:1 body, 3:1 large and UI) with a unit test over the token table.

### 3.3 Theme policy (decision needed, see section 10)
- **Light is the default and is not tied to the device setting.** Recommended: keep the dark tokens but make dark an explicit opt-in on the Profile page (stored in `localStorage`); remove the `system` option. This honours "light by default" at low cost and keeps the already-built dark palette. Alternative: drop dark entirely for this phase.

### 3.4 Typography
- Self-host variable fonts (no Google Fonts request; also removes a third party from the privacy story).
- Recommended: keep Bricolage Grotesque for display headings (brand continuity), replace Hind as the English UI/body face with a UI-grade variable sans (a metric-friendly face with tabular figures, e.g. Inter or Source Sans 3; final pick after a specimen review on real article text). Keep Hind/Noto Sans Devanagari only as a **fallback for Hindi text in admin fields**, so Hindi data still renders.
- Scale (rem): 12 / 14 / 16 (body) / 18 (reading) / 20 / 24 / 30 / 38 / 48, with line-height 1.5 body, 1.65 for article reading, tabular numerals in all tables and stats. Reading measure 60–70ch.

### 3.5 Space, shape, elevation, motion
- 4px base unit; spacing steps 4/8/12/16/24/32/48/64. Page grid: 12 columns, 1200px content max, 24px gutters desktop, 16px mobile. Admin uses a fluid content area beside a fixed sidebar.
- Radius: 6 (controls), 10 (cards), 999 (chips/pills only). Today everything is 12–14 or fully round; reduce to a clear hierarchy.
- Elevation: three levels only (flat, raised, overlay). Cards stay border-first.
- Motion: 120ms (state), 200ms (enter/exit), 300ms (page); easing standard; all gated by reduced-motion. No decorative loops.

### 3.6 Component inventory (new `apps/web/src/ui/`)
Button (primary/secondary/quiet/danger, sizes, loading), IconButton, Input, Textarea, Select, Checkbox, Radio, Switch, Field (label, hint, error; extends current `Field`), Card, Badge/Chip, Tabs (generalised from `AdminTabs`), SegmentedControl, Dialog and Drawer (focus trap, Esc, return focus), Menu/Popover, Tooltip, Toast, Table (sortable, sticky header, row actions, empty state, pagination), Pagination, Breadcrumb, PageHeader, StatCard, ProgressBar/Ring, EmptyState, ErrorState, Skeleton, Stepper, KeyFact (highlight callout), SourceChip, QuestionBubble (existing `OptionButton`). Each ships with: usage notes, keyboard behaviour, a test, and a spot on a dev-only `/ui` gallery route (not shipped to production, or served only in dev).
Rule: **no dependency on a UI framework.** Build on Tailwind + small accessible primitives. If a headless dependency is needed for Dialog/Menu focus management, it is proposed with licence and size before adding.

### 3.7 App shells
- **Student shell**: top bar (brand, five destinations, streak, profile), mobile bottom tabs (Home, Read, Practice, Revise, You), contextual "continue" strip. Patterns becomes a sub-view of Practice and of PYQ pages. Wording to be validated: "Read / Practice / Revise" reflects the journey better than News / PYQs / Study.
- **Admin shell**: left sidebar (Overview, Content, Questions, Review, Insights, Users, Audit log, System), top bar with environment badge, search, role chip; breadcrumbs; dense table pattern; collapses to a drawer on tablet. Existing desk pages are mounted in the new shell unchanged first, then restyled.

---

## 4. Student experience improvements

All use data that already exists unless stated.

1. **Home becomes "Today"**: greeting and streak; **one primary next action** chosen by simple, explainable rules (continue the unfinished practice set; else today's edition if unread; else weakest subject by `bySubject` accuracy with at least N attempts; else revise bookmarks). Each suggestion shows its reason ("You answered 4 of 10 Polity questions correctly this week"). Rules are transparent and deterministic; no opaque scoring. Below: today's edition, "Asked in past papers" strip, progress summary.
2. **Article reading page**: a "Why it matters for UPPCS" panel (subjects, syllabus topics, `caType`, `likelyFormats`, "asked as" PYQ count; only from stored data), a **Key facts** block (`importantFacts`) with "Add to revision", a **Connected PYQs** list (from `NewsPYQMapping`), then **Practice this article** (its `NewsPracticeQuestion`s, labelled AI-drafted/human-reviewed as today). Sticky in-page navigation (Read, Facts, PYQs, Practice) so the flow stays on one page.
3. **PYQ pages**: keep the question layout (`QuestionBody`), add provenance line (paper, year, answer-key kind), "connected current affairs" list, and consistent result states.
4. **Practice and tests**: set builder with clear modes (Practice, Timed test with the paper's marking scheme), progress bar, flag-for-review, keyboard shortcuts (1–4 select, Enter submit, N next), saved-state resume. **Result screen**: score with negative marking breakdown (right/wrong/skipped, marks lost to wrong answers), accuracy by subject and by question format, "review mistakes" button that starts a set from the wrong ones, comparison with the student's previous attempt of the same set. All from `QuestionAttempt` and existing scoring.
5. **Revision**: a "Revise" area with three queues: *My mistakes* (from attempts), *Flashcards from key facts*, *Bookmarks*. Phase B ships the queues from existing data. **Spaced repetition** (next-review dates) needs a new table; scheduled for Phase D (section 6) and is optional.
6. **Progress and insights**: weekly view (days studied, questions answered, accuracy trend per subject), consistency not competition (no leaderboards), clear empty states for new users. Insights wording stays factual ("You attempted 12 questions this week").
7. **Navigation and mobile**: five tabs, thumb-reachable actions, bottom sheet for filters, sticky action bars on practice, 44px targets retained, no horizontal scroll at 360px (verified in tests).
8. **Trust cues**: source chip, "reviewed by editor" and date on articles/questions where the data exists; never show reviewer identity to students (existing rule).

English-only is enforced by tests: no `hi` UI strings rendered in student routes.

---

## 5. Admin command centre

### 5.1 Information architecture
Sidebar: **Overview** · **Content** (articles, edition imports, sources) · **Questions** (PYQ editor, AI drafts, mapping desk) · **Review queue** · **Insights** (learning, content) · **Users** · **Audit log** · **System**. Existing tabs map one-to-one so nothing is lost:
`overview→Overview`, `news→Content`, `pyq→Questions`, `catalog→Content/Taxonomy`, `mapping→Questions`, `sources→Content`, `review→Review`, `evaluation→Insights/Quality`, `students→Users`, `drafts→Questions`.

### 5.2 What each requested metric needs (honest data map)

| Metric / view | Available today? | Source | What is missing |
|---|---|---|---|
| Total registered users | **Yes** | `User` count | none |
| Registration trend (daily/weekly/monthly) | **Yes** | `User.createdAt` | none |
| Active users (DAU/WAU/MAU) | **Partly**: "answered at least one question" only | `QuestionAttempt`/`NewsQuestionAttempt.createdAt` | Reading-only users are invisible; needs activity events. Label must say "answered ≥1 question". |
| Retention (cohort) | **Partly**: "came back and answered", by signup week | same | True app-return retention needs events/last-seen |
| Session duration | **No** | — | Needs foreground-time measurement (see 6) |
| Learning activity and practice behaviour | **Yes** | attempts: mode, correctness, points, timestamps, subject via question | Time-per-question not stored |
| Learning progress | **Yes** | existing `/practice/progress` logic, aggregated | aggregate endpoint |
| Articles created/published/drafted/archived | **Yes** | `CurrentAffair.createdAt`, `publicationStatus`, `status` | per-day counts need an endpoint |
| Content engagement (reads) | **No** | — | `article_opened` events |
| Bookmarks per article | **Yes** | `CurrentAffairBookmark` | none |
| PYQ and question usage | **Yes** | attempts per question; mistakes rate | none |
| Content gaps | **Yes (derived)** | articles with no published mapping; subjects/topics with few published questions; unreviewed AI drafts; mapping disagreement from `EvalJudgment` | queries only |
| User management | **Partly** | list/search students (email, name, role) | role change, deactivate, reset-password flow, pagination |
| Audit log | **No** | — | new table (6) |
| System health | **Partly** | `/api/v1/health` | DB latency, migration version, last import time, error counts |
| Role-based permissions | **No** | only STUDENT/ADMIN | new roles (6) |

Rule: **a tile ships only when its data source exists.** Anything marked "No" is shown as "Not collected yet" with a link to its instrumentation task, never as a zero or sample figure.

### 5.3 Views
- **Overview**: today's registrations, answering-active users (yesterday/7d/30d), review-queue size and oldest item age, articles by status, last import, system status. Every tile states its definition on hover/tooltip.
- **Learning insights**: answering-active trend, attempts per day, accuracy by subject, most-missed questions, questions never attempted, practice-mode split.
- **Content insights**: pipeline funnel (draft → review → published → archived), publishing cadence, coverage by subject/topic, unmapped articles, stale content, mapping-quality summary (existing Evaluation desk).
- **Users**: paginated table, search, role, joined, last answered (derived), status; role/disable actions for super-admins only; privacy: email visible only to roles that need it; analytics views use aggregates and suppress groups under 5 users.
- **Audit log**: append-only list, filter by actor/action/entity/date.
- **System**: health checks, versions, queue depths; links to Render dashboard are text only (no automation of Render).

### 5.4 Roles (proposal, needs your decision)
`SUPER_ADMIN` (users, roles, audit, system), `EDITOR` (create/edit content, import, draft questions; cannot publish), `REVIEWER` (verify and publish, mappings), `ANALYST` (read-only insights, aggregates only), `STUDENT`. Permission matrix lives in one file and is enforced by a single middleware `requirePermission('news:publish')`; each route migrates from `requireAdmin` explicitly with a test per route (allowed role passes, others 403, anonymous 401). Existing `ADMIN` becomes `SUPER_ADMIN` in the migration so no current access is lost.

---

## 6. Backend and database changes (all additive; none made yet)

| ID | Change | Why | Impact / risk |
|---|---|---|---|
| D1 | `UserRole` enum gains `SUPER_ADMIN`, `EDITOR`, `REVIEWER`, `ANALYST`; existing `ADMIN` rows migrated to `SUPER_ADMIN` | RBAC | **High**: touches auth middleware, JWT payload reads, every admin route, tests, audit scripts (`prisma/audit/accounts.ts` roles, `security.cjs`). Staged: add values first, switch middleware, remove `ADMIN` later. |
| D2 | `AuditLog` table: `id, actorId, action, entityType, entityId, at, metadata(json, no content bodies, no PII beyond ids)`; written inside the same transaction as the action; append-only (no update/delete routes) | G7 | Low risk, additive migration. |
| D3 | `ActivityEvent` table: `id, userId, type(enum), entityType?, entityId?, occurredAt`; **no IP, no user-agent, no free text, no device fingerprint**; enum limited to the events in 7.2 | engagement and true activity | Medium: write volume, indexes `(type, occurredAt)`, `(userId, occurredAt)`; batch endpoint with rate limit and payload cap. |
| D4 | `User.lastSeenAt` (date-granular update at most once per day) | cheap retention without a full event feed | Low. |
| D5 | `DailyMetric` rollup table (date, metric key, dimension, value) filled by a nightly job | keeps dashboards fast and lets raw events expire | Medium: needs a scheduler (Render cron or an in-process timer on a single instance); decision pending. |
| D6 | `FlashcardProgress` table (userId, currentAffairId, factIndex, box/nextReviewAt, updatedAt) | G8 and spaced repetition | Medium: migration of existing `localStorage` data is import-on-first-login, not automatic; owner decision whether in this phase. |
| D7 | New read-only admin endpoints under `/admin/insights/*` and `/admin/system` returning **aggregates only** | 5.2 | No change to existing contracts. |
| D8 | `PATCH /admin/users/:id` (role, disabled), `User.disabledAt` | user management | Auth must refuse disabled accounts; add tests. |

Existing API contracts: **no existing response shape changes.** New fields are added, never renamed or removed. Any exception is documented and agreed first.

---

## 7. Privacy and security

### 7.1 Principles
Collect the minimum to improve the product; separate **learning records** (attempts, bookmarks: needed for the service) from **behavioural analytics** (events: optional, can be switched off); no third-party analytics scripts; analytics data never leaves our database.

### 7.2 Proposed event list (the whole list)
`login_succeeded` (also updates `lastSeenAt`), `article_opened` (id), `article_read_completed` (id, reached end), `pyq_opened` (id), `practice_session_started` / `practice_session_completed` (mode, count), `flashcard_reviewed` (id, outcome), `bookmark_added`. Anything else needs a written justification added here.
Active time: optional `active_seconds` summed per day from a foreground-only heartbeat (page visible and a recent pointer/scroll event; **no keystroke capture, no content capture, no pointer coordinates**), capped (e.g., 120 minutes/day) and stored as a daily number, not as a timeline. If you prefer to avoid it entirely, "session duration" stays "Not collected".

### 7.3 Never collected
Passwords or hashes in events, keystrokes, text typed into fields, message content, clipboard, IP addresses or user agents in event rows, precise location, contacts, cross-site identifiers.

### 7.4 Transparency and control
- Plain-language **"Your data and activity"** page in Profile: what is recorded and why, with the event list from 7.2, a switch **"Share usage analytics"** (default on only if you approve; otherwise default off, opt-in), **Download my data** and **Delete my activity** actions. Learning records stay while the account exists and are removed with the account (cascade already in schema).
- First-run notice (one line, dismissible) linking to the page. Text to be reviewed by you or counsel before launch; I am not providing legal advice and the Indian DPDP Act obligations should be confirmed by a qualified person.

### 7.5 Access and retention
- Insights endpoints require `ANALYST`, `REVIEWER` (content only) or `SUPER_ADMIN`; per-user event lists require `SUPER_ADMIN` and are themselves audit-logged.
- Aggregates suppress cells with fewer than 5 users.
- Raw `ActivityEvent`: 13 months, then deleted; `DailyMetric`: kept while useful; `AuditLog`: 24 months minimum. A retention job and a test that it deletes only expired rows are required.
- Security: rate-limit the event endpoint, validate with Zod, reject unknown event types, cap batch size, CSRF not applicable to bearer tokens but XSS is: tighten CSP (helmet defaults exist; self-hosted fonts remove a third-party source), and consider moving the token to an httpOnly cookie before analytics goes live (backlog item 15; it is a **separate high-risk change** needing your decision).

---

## 8. Implementation phases

Every phase ends with: typecheck, lint, unit tests, API permission tests, a responsive check at 360/768/1280px, an accessibility check (automated plus keyboard walk-through), regression tests for existing workflows, and a short report. Each phase is its own set of small commits so any step can be reverted.

### Phase A: Design foundation and shared components
A1 Add DOM test environment (happy-dom + Testing Library as dev dependencies; documented). A2 Token layers and contrast test; light default and theme switch decision applied. A3 Self-hosted fonts. A4 `ui/` primitives with tests and a dev-only gallery. A5 Student and admin **shell components** (no page rewrites). A6 Codemod `slate/red/amber/green/emerald` usages to semantic tokens. A7 Break up dense files only when a file is touched (no big-bang reformat).
Exit: all existing tests green, pages visually equivalent or better, no API/schema change.

### Phase B: Student experience
B1 Home → Today with explainable next action. B2 Article page with why-it-matters, key facts, connected PYQs, practice. B3 PYQ/practice/test flow, result diagnosis, review-mistakes. B4 Revise area from existing data (mistakes, bookmarks, flashcards still local). B5 Progress insights. B6 Mobile navigation and states (empty/loading/error). 
Exit: e2e journey tests (read → facts → PYQ → practice → result → revise) on desktop and mobile; answer-visibility tests unchanged and passing.

### Phase C: Admin command centre
C1 Admin shell and sidebar, existing desks mounted unchanged. **Acceptance: the Create PYQ form no longer stretches to about 49,000 px with a long PYQ list (known issue, see A7 plan).** C2 Overview from existing data (D7 endpoints for counts only). C3 Users table (pagination, search) with safe actions. C4 RBAC (D1, D8) behind a feature flag, route by route. C5 Audit log writes (D2) and viewer. C6 Content insights from existing tables. C7 System page.
Exit: permission matrix tests for every admin route and role; no student ever receives an admin or answer field (existing `security.cjs` extended and re-run on a fresh audit stack).

### Phase D: Analytics and instrumentation
D3/D4/D5 events, last-seen, rollups; client emitter with consent switch; privacy page, export and delete; retention job; learning insights views that need events; optional D6 flashcard sync and spaced repetition.
Exit: privacy checklist (7.2–7.5) verified by tests, including "no event row contains any field outside the schema" and "opt-out stops writes".

### Phase E: Accessibility, responsive QA and regression
Keyboard-only and screen-reader pass (NVDA/VoiceOver, scripted checklist), axe in Playwright for each route, zoom 200% and text-spacing checks, reduced-motion check, contrast report, cross-browser smoke (Chromium plus Firefox/WebKit if available), full regression of audit scripts against a fresh audit stack that **you** create (I do not touch Render).
Exit: written results with PASS/FAIL/BLOCKED per check.

Order note: A before B and C; C1–C3 and B can run in parallel only if you want faster, larger reviews. D depends on your privacy decisions and C4/C5.

---

## 9. Testing and acceptance criteria

- **Unit**: tokens (contrast table), components (props, states, keyboard), selectors/pure logic (next-action rules, retention math), permission matrix.
- **API integration**: each new endpoint: anonymous 401, wrong role 403, right role 200, shape contains no forbidden keys (`correctOptionId`, `sourceText`, `passwordHash`, reviewer ids), aggregates suppress small cells, event endpoint rejects unknown/oversized payloads, rate limit works, opt-out honoured, retention job.
- **Migration**: forward-only migration test on a copy of the schema with sample data (existing rows survive; `ADMIN` → `SUPER_ADMIN`).
- **E2E (Playwright)**: student journey on desktop and mobile; admin shell navigation; role-restricted screens; theme default is light regardless of device setting.
- **Accessibility**: axe zero serious/critical on every route; focus order, focus return from dialogs; labels for icon buttons; 44px targets.
- **Responsive**: 360, 768, 1280px: no horizontal scroll, no clipped controls.
- **Regression**: all current suites (API 161, web 94, e2e, audit scripts) stay green; current behaviours explicitly kept: answers only after an attempt, drafts hidden, negative marking, rate limits, CORS 403.
- Acceptance is **PASS only when run and shown**; unrun items are reported BLOCKED.

---

## 10. Risks, high-risk changes and dependencies

### High-risk changes (I will not start these without your explicit go-ahead)
1. **Role model change (D1)**: touches auth on every admin route; mis-migration could lock out admins or over-grant. Mitigation: additive enum, `ADMIN` kept working until the last step, per-route tests, run on an audit stack first.
2. **Database migrations on production (D1–D6)**: owner deploys; additive only, but index builds on large tables need care. Production DB is not touched by me.
3. **New behavioural tracking (D3)**: privacy, consent wording, retention. Needs your approval of the event list and defaults.
4. **Moving the auth token to httpOnly cookies**: changes login, CORS and CSRF design. Recommended but separate.
5. **Default theme change**: every returning dark-mode user sees a different app; announce in release notes.
6. **Shell and navigation restructure**: breaks bookmarks/links if routes change. Mitigation: **keep every existing route URL**; add redirects only, never remove.
7. **Admin analytics query load** on a shared Render Postgres: aggregates over attempts need indexes and caching; use `DailyMetric` and short TTL caches.
8. **Large refactor of dense files**: regression risk; mitigated by DOM tests added first and touching files only when needed.

### Other risks and dependencies
- Render billing issue noted in the audit (service suspension risk).
- Single API instance and in-memory limiter (backlog B4): adding an events endpoint raises traffic; the limiter must be shared or the endpoint kept modest.
- No scheduler exists for rollups/retention: needs Render cron (cost) or an in-process job (single-instance only).
- New dev dependencies (happy-dom, Testing Library, optional headless-UI primitives, font files) require your approval; no runtime UI framework.
- Content correctness (backlog B2) still gates real students; this plan does not change that.
- Cross-browser and assistive-technology testing may be limited from this environment (BLOCKED items will be reported honestly).
- Design validation: I can build and screenshot, but real learner feedback is not available to me; treat the UX as hypotheses until you test with a few aspirants.

### Decisions I need from you (with my recommendation)
1. **Theme**: light default, dark as opt-in on Profile. (Recommended) / remove dark.
2. **Fonts**: self-host, keep Bricolage for headings, new English UI face. (Recommended)
3. **Roles**: adopt SUPER_ADMIN/EDITOR/REVIEWER/ANALYST now (Phase C) or defer and keep ADMIN only. (Recommend adopt, staged.)
4. **Analytics defaults**: events on by default with a visible switch, or **off until the student opts in**. (I recommend opt-in for behavioural events; learning records unaffected.)
5. **Active time/session duration**: collect (capped heartbeat) or leave "Not collected". (Recommend leave out initially.)
6. **Flashcard sync and spaced repetition** in this programme or later. (Recommend Phase D, after the basics.)
7. **Student nav labels**: Read / Practice / Revise vs current News / PYQs / Study. (Recommend change after you review a mock.)
8. **Cookie-based auth** now or later. (Recommend before analytics goes live.)
9. **Cadence**: one reviewable phase at a time (recommended), or multiple at once.

### Proposed first step after your approval
Phase A1–A4 only: DOM test environment, token layers with the light default, self-hosted fonts and the primitives with a dev gallery. No schema, API or route changes. I will show screenshots (desktop and phone) and the test results before moving to Phase B.
