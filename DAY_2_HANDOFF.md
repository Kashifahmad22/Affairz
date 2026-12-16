# Affairz — Day 2 Handoff

## Project overview

Affairz is a UPPCS-first current-affairs intelligence and practice platform. It connects verified editorial context, authentic previous-year questions, syllabus structure, and deliberate student practice. The current product is a maintainable foundation; RAG and AI retrieval are intentionally deferred until the verified dataset is strong enough to evaluate.

## Current scope and stack

The current scope is Uttar Pradesh PCS / UPPCS, with examination, subject, topic, current-affair, PYQ, mapping, bookmark, and practice workflows in place.

- TypeScript monorepo managed with pnpm workspaces.
- React, Vite, React Router, TanStack Query, and Tailwind CSS frontend.
- Node.js, Express, Zod, JWT, bcryptjs, CORS, and Helmet API.
- PostgreSQL with Prisma ORM and migrations.
- Vitest for unit/API tests and Playwright for browser validation.

## Architecture

```text
apps/web       React student and admin interface
apps/api       Express API, auth, CMS, catalog, bookmarks, practice
packages/*     Shared types and validation schemas
prisma/        Schema, migrations, and seed script
tests/e2e/     Responsive and authenticated Playwright journeys
docs/          Product, architecture, database, decisions, roadmap
```

The frontend owns presentation, routing, query caching, language toggling, and bearer-token storage. The API owns validation, authorization, business rules, public projections, and persistence. Shared packages contain reusable type and validation definitions.

Authentication uses JWT bearer tokens. The frontend stores the token in `localStorage`; the API validates it with `requireAuth`, and admin routes additionally use `requireAdmin`. This milestone deliberately retains bearer authentication and does not migrate to cookies.

## Completed milestones

- Milestone 1: repository foundation, environment loading, Prisma baseline, API/web shells, shared packages, and development documentation.
- Milestone 2: first vertical workflow from admin content creation through student reading and practice.
- Milestone 3: admin content desk and student experience improvements.
- Milestone 3.1: admin CMS and entity-management completion.
- Milestone 3.2: PYQ structured data, mapping desk improvements, bookmark and practice-history work, and responsive smoke coverage.
- Milestone 3.3: final CMS/editor gaps and browser-validation preparation.
- Milestone 3.4: authenticated admin and student browser journeys, security checks, responsive validation, and regression closure.

## Current functionality

- Student registration and login; seeded admin login.
- News CMS with create, edit, verify, publish, archive, search, and filters.
- PYQ CMS with edit persistence, translations, options, explanations, structured data, and five formats: single correct, multiple statements, assertion/reason, match following, and chronology.
- Subject and topic catalog management.
- News–PYQ mappings with search, subject/topic filters, relevance strength, explanations, editing, and removal.
- Published current-affairs browsing and article detail pages.
- Related PYQ browsing with public answer-key redaction.
- Per-user article and PYQ bookmarks.
- Practice submission, server-generated feedback, statistics, and attempt history.
- Authenticated admin and student browser journeys validated through Playwright.
- English/Hindi interface support and responsive smoke checks at 375, 768, 1024, and 1440 pixels.

## Database

Core models include users and roles, examinations, subjects, topics, current affairs, PYQ papers, PYQ questions, options, mappings, bookmarks, question attempts, and supporting relations.

Migration history:

1. `20261212211806_initial_foundation`
2. `20261212213512_milestone2_workflow`
3. `20261212214833_milestone3_admin_student`
4. `20261212220220_milestone3_2_pyq_structured_data`

The database is up to date. The fourth migration is applied and its database checksum matches the migration file. It must not be rewritten; future schema changes require a new migration.

## Development setup

Required tools:

- Node.js 22.x was used for validation.
- pnpm 11.25.0.
- PostgreSQL available at the configured `DATABASE_URL`.
- Chromium for Playwright browser tests. If the repo's pinned Playwright does not match the installed browser (for example `/opt/pw-browsers/chromium` in the sandbox), run e2e with a throwaway `playwright.local.config.ts` that spreads the base config and sets `use.launchOptions.executablePath` to that browser, then run `pnpm exec playwright test -c playwright.local.config.ts --trace off`. The file is gitignored; never commit it.

Install dependencies:

```powershell
pnpm install
```

Copy `.env.example` to `.env` and provide values for these names:

```text
DATABASE_URL
API_PORT
WEB_ORIGIN or WEB_ORIGINS
JWT_SECRET
JWT_EXPIRES_IN
VITE_API_URL
ADMIN_EMAIL
ADMIN_PASSWORD
ADMIN_NAME
```

Do not commit `.env` or real credentials.

Start PostgreSQL, then run migrations and seed the configured admin:

```powershell
pnpm exec prisma migrate dev
pnpm db:seed
```

Run development servers:

```powershell
pnpm dev
```

Run validation:

```powershell
pnpm test
pnpm test:e2e
pnpm typecheck
pnpm lint
pnpm build
pnpm exec prisma migrate status
pnpm exec prisma generate
```

## Quality status

The approved validation set passed:

- API tests: 8 passed.
- Frontend tests: 1 passed.
- Authenticated browser journeys: 2 passed.
- Responsive browser tests: 8 passed.
- Workspace typechecks: passed.
- Workspace lint: passed.
- Production builds: passed.
- Prisma migration status: up to date.
- Prisma generation: passed.

Security coverage now verifies admin authorization, invalid and expired JWT rejection, unpublished-content rejection, public answer-key redaction, bookmark scoping, and attempt scoping.

Known technical debt:

- JWTs remain in browser local storage and should be revisited for a production threat model.
- The content model and retrieval layer are not yet an AI/RAG system.
- Test data cleanup is intentionally conservative; review local E2E records when reusing a development database.
- Editorial quality and dataset provenance still require human review.

## Day 2 Phase 0: correctness and security fixes

Before starting the Intelligence Engine, a review found and fixed these defects. Each has a regression test in `apps/api/src/regressions.test.ts`.

- Public news detail and related-PYQ responses leaked `correctOptionId` and `structuredData` of mapped questions. All public PYQ embeds now use a shared redacted projection.
- A news PATCH that sent one relation list (for example `subjectIds`) wiped the others (topics, examinations).
- Replacing PYQ options without resending `correctLabel` silently cleared the answer key; the previous correct label is now kept. A `correctLabel` that matches no option returns 400 instead of 500.
- Students could bookmark unpublished content, and the bookmark list exposed answer keys.
- Practice attempts accepted an option belonging to another question.
- The JWT's embedded role was trusted until expiry; the role is now read from the database on each request.
- Unknown `/api/v1` paths returned 401 because admin catalog routes were mounted on `/api/v1`; they now live under `/api/v1/admin` and unknown paths return 404.
- `pnpm db:seed` did not load `.env` and failed with a missing `DATABASE_URL`.
- `apps/web/index.html` had no `<head>`: no viewport meta, title or favicon. The missing favicon's 404 failed every responsive smoke test.

After Phase 0: API tests 15 passed, frontend 1, Playwright 10 (8 responsive, 2 authenticated); typecheck, lint and build pass.

## Day 2 starting point: Affairz Intelligence Engine

The recommended next milestone is the Affairz Intelligence Engine. Do not begin with embeddings or RAG implementation. Progress in this order:

1. Prepare a small, verified UPPCS dataset.
2. Add verified current-affairs articles and authentic PYQs.
3. Create manually reviewed syllabus and news–PYQ mappings.
4. Evaluate semantic retrieval against representative questions.
5. Introduce embeddings and vector search only when the dataset is ready.
6. Introduce RAG after retrieval quality can be measured and reviewed.

The evaluation set, provenance, relevance labels, and failure analysis should be treated as first-class deliverables of Day 2.

## Phase 1 status: Intelligence Engine foundation

Built (branch `claude/admiring-wozniak-19rjx7`, tasks 1-14): `Source` tracking and provenance fields; one new migration (`phase1_intelligence_foundation`); a versioned import format; an admin review queue (approve/reject creates `VERIFIED` + `DRAFT` records); admin Sources, Review queue and Evaluation desks; mains (`DESCRIPTIVE`) questions that are never practised; the Python toolkit in `tools/` (see `tools/README.md`) with `affairz import`, `pyq from-csv`, `pyq extract` (`--series`, `--no-ocr`, `--extractor ai`, `--max-pages`), `article draft`, `eval linking` and `eval backtest` (both with `--dry-run`); and stored evaluation runs. Design: `docs/superpowers/specs/2026-12-16-intelligence-engine-phase-1-design.md`.

Guards: blank-option questions and articles with the placeholder text `TODO: write summary` cannot be approved; provenance is server-authoritative; AI output is always marked and reviewed. Decision: no student-facing score until it beats the baselines.

Not verified: live Gemini calls, real OCR (Tesseract/Poppler not installed in the sandbox), real UPPSC PDF layouts, and `affairz import` against a live API from the toolkit. Known limitations (partial blank options approvable, Hindi option labels unsupported, miss truncation keeps worst-ranked misses across years, etc.) are listed in `tools/README.md`.

Model routing: the repo has a lowercase `claude.md` containing the owner's Model Routing Protocol. Do not rename it.

## Roadmap (owner-confirmed direction)

The product goal is to fetch daily current affairs from owner-provided sources and offer PYQ-based questions, MCQs, quizzes, flash notes, summaries and more. Phase 1 is only the foundation: daily fetching, MCQ/quiz generation and flash notes are **not** in Phase 1. When built they must be AI-marked, human-reviewed and never presented as real PYQs. Suggested order:

1. Load real data and read the baseline measurements.
2. Daily ingest pipeline for owner-provided sources.
3. Question generation (AI-marked, reviewed).
4. Flash notes and summaries.
5. Embeddings/RAG and a predictability signal, compared against the Phase 1 baselines.

See `docs/DEVELOPMENT_ROADMAP.md`. The earlier Day 2 starting-point list above still applies: do not begin with embeddings before real data is loaded and measured.

## Next session (product direction, 2026-12-16)

Read first: `docs/PRD_MVP.md`, `docs/SOP.md`, `docs/SOURCES_RESEARCH.md`, `docs/MAGAZINE_PATTERN_ANALYSIS.md`.

Owner decisions: the owner reviews and publishes daily content; English first, Hindi later; The Hindu editorial is the intended main source of truth, but see the licensing constraint in `docs/SOURCES_RESEARCH.md` (restricted text is not uploaded or sent to the AI; own-words notes plus link are). The owner confirmed that the institute magazines shared are paid products; the copies carry free-PDF-site watermarks, so get legitimate copies and keep them in `data/` only.

The owner will bring in the next session: the real UPPSC PYQ PDFs (10–15 years), the older weekly institute magazines, and The Hindu's terms page text.

Suggested first steps: (1) load the PYQs with the Phase 1 toolkit and review them; (2) build the pattern miner (flag current-affairs questions, parse structure, tag subjects) to produce the PYQ pattern spec; (3) build the own-notes daily workflow on top of the existing News desk; (4) only then generation.
