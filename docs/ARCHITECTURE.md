# Architecture

The monorepo separates `apps/web` (React/Vite presentation) and `apps/api` (Express REST boundary). Prisma is the only database access layer. `packages/shared-types` and `packages/validation` hold contracts that can be reused by both apps.

The API uses versioned routes under `/api/v1`, a consistent `{ success, data, meta }` response shape, Zod request validation, centralized errors, Helmet, CORS, and JWT bearer authentication. Public content is filtered to `VERIFIED`; write/admin modules will be added as a separate milestone.

The browser currently uses a small language dictionary and TanStack Query is installed for server-state features. No AI or vector infrastructure is present.

Milestone 2 adds protected admin routes for content entry and publication, published/verified-only student reads, mapping routes, and authenticated practice attempts. Answer evaluation is performed by the API against the stored verified answer; the browser never supplies a correctness value.

## Public data projections

Every student-facing response that embeds a PYQ uses `publicPyqSelect` from `apps/api/src/lib/publicProjections.ts`. It never returns `correctOptionId`, `structuredData`, or workflow statuses. Practice lists use `practicePyqSelect`, which also withholds explanations until an attempt is submitted. Do not use `include: { pyqQuestion: true }` in a public route; Prisma `include` returns every scalar column, answer key included.

## Authentication

`requireAuth` verifies the JWT and then loads the user from the database, so the role used for authorization is the current one. A demoted or deleted account loses access immediately rather than when its token expires.

## Phase 1: sources, import and evaluation

Spec: `docs/superpowers/specs/2026-12-16-intelligence-engine-phase-1-design.md`. Phase 1 is a measurement foundation; it adds no crawling, embeddings, RAG or student-facing score.

- **Sources and provenance.** `Source` records where content comes from and its `displayPolicy` (`SUMMARY_WITH_LINK` or `FULL_TEXT_LICENSED`). `sourceText` is stored but returned to students only for `FULL_TEXT_LICENSED` sources. Student routes embed current affairs through `publicNewsSelect` and PYQs through `publicPyqSelect`.
- **Import flow.** The Python toolkit (`tools/`) turns PDFs, CSVs or editorial files into a versioned JSON document (Zod in `apps/api/src/modules/imports/format.ts`, exported to `docs/import-format-v1.schema.json`, which is structural only; the API enforces the refinements). `POST /api/v1/admin/imports` validates it and stages an `ImportBatch` with `ImportItem` rows; nothing is rejected half-way. An admin approves or rejects each item in the review queue; approval creates the record as `VERIFIED` + `DRAFT`, recording the reviewer and time, in one transaction. Items carry paper/file/source context under a reserved `_context` payload key. Imports and eval routes use a 10 MB JSON limit mounted before the global 1 MB parser.
- **AI marking.** AI output is always marked (`extractionMethod = AI`, `aiDrafted = true`) and always reviewed. AI keys exist only in the toolkit environment.
- **Evaluation.** Admins judge article/question pairs (`EvalJudgment`: HIGH, MEDIUM, LOW, NOT_RELATED). The toolkit exports judgments, runs BM25 linking and a year-by-year backtest (BM25 and a subject-frequency baseline), and posts `EvalRun` + `EvalMiss` rows. The admin Evaluation desk displays them.
- **Admin routes added:** `/admin/sources`, `/admin/imports`, `/admin/eval`. Web desks: Sources, Review queue, Evaluation.

## Model routing

The repo has a lowercase `claude.md` at the root holding the owner's Model Routing Protocol. Keep that exact name; do not rename it.
