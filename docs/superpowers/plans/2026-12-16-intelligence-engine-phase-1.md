# Intelligence Engine Phase 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build source tracking, provenance, a reviewed import pipeline, a Python extraction/AI/evaluation toolkit, and stored evaluation results, so Affairz can ingest Prelims and Mains PYQs and owner-provided editorials and measure linking and predictability before any embeddings exist.

**Architecture:** The Express/Prisma API owns all data: sources, provenance fields, a staging area (`ImportBatch`/`ImportItem`) approved through an admin review queue, judgments, and evaluation runs. A new Python package in `tools/` extracts PYQs from UPPSC PDFs (text layer, Tesseract OCR, or an AI provider), drafts article imports, and runs BM25 linking and backtest evaluations. The two halves meet at one versioned JSON import format (Zod in the API, exported as JSON Schema for Python) and the admin API.

**Tech Stack:** TypeScript, Express, Prisma 6, PostgreSQL 16, Zod 3, `zod-to-json-schema`, React 18, TanStack Query, Vitest, Playwright; Python 3.12+, `typer`, `httpx`, `jsonschema`, `pypdf`, `pytesseract`, `pdf2image`, `rank-bm25`, `google-genai` (optional extra), `pytest`, `fpdf2` (tests only).

**Spec:** `docs/superpowers/specs/2026-12-16-intelligence-engine-phase-1-design.md`

## Global Constraints

- Prisma migrations are append-only. Add exactly one new migration, `phase1_intelligence_foundation`; never edit the four existing ones.
- Every student-facing route that embeds a PYQ uses `publicPyqSelect`; every one that embeds a current affair uses the new `publicNewsSelect`. `sourceText`, `correctOptionId`, `structuredData`, reviewer IDs and extraction metadata never reach student routes. `sourceText` is returned to students only when the article's source has `displayPolicy = FULL_TEXT_LICENSED`.
- Nothing created by an import is live until an admin approves it. Approval creates records as `VERIFIED` + publication `DRAFT`, recording `reviewedById` and `reviewedAt`.
- AI output is always marked (`extractionMethod = AI` on PYQs, `aiDrafted = true` on articles) and always goes through review.
- AI keys and the admin token are read only from environment variables in the Python toolkit: `AI_PROVIDER` (`none` default, `gemini`), `GEMINI_API_KEY`, `GEMINI_MODEL` (default `gemini-2.5-flash`), `AFFAIRZ_API_URL` (default `http://localhost:4000/api/v1`), `AFFAIRZ_ADMIN_TOKEN`. Never in the API, web app or repo.
- Official PDFs live under `data/`, which is git-ignored. The database stores file names and SHA-256 hashes only.
- No invented questions, editorials, answers or labels anywhere but test fixtures, and fixtures are visibly synthetic (prefix `Synthetic`).
- Scope: Prelims GS (multiple choice) and Mains (descriptive). CSAT is excluded. Mains questions are not practised.
- Evaluation constants: candidate window = 365 days strictly before the stage's `heldOn`; minimum candidates for a testable year = 20; reported cut-offs k = 5 and 10; BM25 `k1 = 1.5`, `b = 0.75`.

## Review Focus

- **Private text leaking through bookmarks or the news list.** The bookmark list currently returns `currentAffair: true`, which would include `sourceText`. Expected: no student route ever returns `sourceText` for a `SUMMARY_WITH_LINK` source. Test in Task 3.
- **Approving the same item twice** (double click, two tabs). Expected: the second approval returns 409 and creates no second record. Test in Task 5.
- **An extracted question with Hindi but no English text** (OCR failed on the English half). Expected: the import is accepted; approval returns 400 "English text is required" until the reviewer fills it in. Test in Task 5.
- **An answer key that names a label the question doesn't have, or a Mains item carrying options.** Expected: the import is rejected with 400 naming the item index; nothing is staged. Test in Task 4.
- **A backtest year with too few editorials, or an editorial dated on exam day.** Expected: the year is reported `untestable` with the count, not scored or crashing; exam-day editorials are excluded (strictly before `heldOn`). Test in Task 12.

---

## File Structure

```
prisma/schema.prisma                         + Source, ImportBatch, ImportItem, EvalJudgment, EvalRun, EvalMiss; new fields; DESCRIPTIVE
prisma/migrations/<ts>_phase1_intelligence_foundation/
prisma/seed.ts                               + UPPSC official source
apps/api/src/lib/publicProjections.ts        + publicNewsSelect, marks/wordLimit, practice excludes DESCRIPTIVE
apps/api/src/modules/sources/adminRoutes.ts  Source CRUD
apps/api/src/modules/imports/format.ts       Zod import format v1 (single source of truth)
apps/api/src/modules/imports/contentHash.ts  normalise + SHA-256
apps/api/src/modules/imports/stage.ts        validate document → batch + items
apps/api/src/modules/imports/approve.ts      approve/reject item → live records
apps/api/src/modules/imports/adminRoutes.ts  HTTP layer
apps/api/src/modules/eval/adminRoutes.ts     judgments, export, runs, misses
apps/api/scripts/emit-import-schema.ts       writes docs/import-format-v1.schema.json
docs/import-format-v1.schema.json            generated, committed
apps/web/src/pages/admin/SourcesDesk.tsx
apps/web/src/pages/admin/ReviewQueue.tsx
apps/web/src/pages/admin/EvaluationDesk.tsx
tools/pyproject.toml, tools/README.md
tools/affairz_tools/{cli,config,schema,api_client,hashing}.py
tools/affairz_tools/pdf/{text,ocr}.py
tools/affairz_tools/pyq/{parse,bilingual,answer_key,build}.py
tools/affairz_tools/ai/{base,gemini,registry}.py
tools/affairz_tools/article/draft.py
tools/affairz_tools/evaluation/{tokenize,bm25,metrics,linking,backtest,export}.py
tools/tests/...
```

---

### Task 1: Data model and migration

**Files:**
- Modify: `prisma/schema.prisma`, `prisma/seed.ts`, `.gitignore`
- Create: `prisma/migrations/<timestamp>_phase1_intelligence_foundation/migration.sql` (generated)

**Interfaces:**
- Produces (Prisma models/enums used by every later task):
  - `enum SourceKind { NEWSPAPER_EDITORIAL NEWS_REPORT GOVERNMENT MAGAZINE OFFICIAL_COMMISSION OTHER }`, `enum DisplayPolicy { SUMMARY_WITH_LINK FULL_TEXT_LICENSED }`, `enum ContentKind { EDITORIAL NEWS EXPLAINER }`, `enum ExamStage { PRELIMS MAINS }`, `enum ExtractionMethod { MANUAL PDF_TEXT OCR AI }`, `enum AnswerKeyKind { PROVISIONAL FINAL NONE }`, `enum ImportKind { PYQ ARTICLE }`, `enum ImportItemStatus { PENDING APPROVED REJECTED }`, `enum JudgmentLabel { HIGH MEDIUM LOW NOT_RELATED }`, `enum EvalKind { LINKING BACKTEST }`; `QuestionFormat` gains `DESCRIPTIVE`.
  - `Source { id, name @unique, kind, homepageUrl?, language Language @default(EN), displayPolicy @default(SUMMARY_WITH_LINK), active @default(true), createdAt, updatedAt }`.
  - `CurrentAffair` + `sourceId? → Source`, `originalUrl?`, `retrievedAt?`, `sourceText? @db.Text`, `contentKind @default(NEWS)`, `reviewedById? → User`, `reviewedAt?`, `aiDrafted @default(false)`.
  - `PYQPaper` + `sourceId?`, `stage @default(PRELIMS)`, `paperCode?`, `heldOn? @db.Date`, `bookletSeries?`, `fileName?`, `fileSha256?`, `officialUrl?`, `answerKeyKind @default(NONE)`, `answerKeyFileSha256?`.
  - `PYQQuestion` + `marks?`, `wordLimit?`, `pageNumber?`, `extractionMethod @default(MANUAL)`, `extractionConfidence? Float`, `reviewedById?`, `reviewedAt?`, `contentHash?` with `@@index([contentHash])`.
  - `ImportBatch { id, kind, formatVersion Int, fileName?, fileSha256?, toolVersion?, createdById → User, itemCount Int, createdAt }`.
  - `ImportItem { id, batchId → ImportBatch (cascade), position Int, payload Json, status @default(PENDING), duplicateOfQuestionId?, reviewNote?, reviewedById?, reviewedAt?, createdRecordId? }`, `@@unique([batchId, position])`, `@@index([status])`.
  - `EvalJudgment { currentAffairId, pyqQuestionId (both cascade), label, judgedById → User, judgedAt @default(now()), note? }`, `@@id([currentAffairId, pyqQuestionId])`.
  - `EvalRun { id, kind, method, params Json, gitSha?, datasetSummary Json, metrics Json, createdAt }`; `EvalMiss { id, runId → EvalRun (cascade), detail Json }`.
  - User relations named `ReviewedArticles`, `ReviewedQuestions`, `ImportBatches`, `Judgments` (two user relations to the same model need names).

- [ ] **Step 1: Edit `prisma/schema.prisma`** with the models above. Every new column on an existing table is optional or has a default, so existing rows migrate without data changes.
- [ ] **Step 2: Generate the migration**

Run: `pnpm exec prisma migrate dev --name phase1_intelligence_foundation`
Expected: a new migration folder; "Your database is now in sync with your schema." `git diff prisma/migrations` shows no change to the four existing folders.

- [ ] **Step 3: Seed the official source.** In `prisma/seed.ts`, upsert `Source { name: 'UPPSC', kind: OFFICIAL_COMMISSION, homepageUrl: 'https://uppsc.up.nic.in', language: HI }`. Add `data/` to `.gitignore`.
- [ ] **Step 4: Verify** — Run: `pnpm db:seed && pnpm typecheck && pnpm test`. Expected: seed exits 0; typecheck clean; 15 API + 1 web tests pass.
- [ ] **Step 5: Commit** — `git commit -m "feat(db): sources, provenance, imports and evaluation models"`

---

### Task 2: Sources admin API

**Files:**
- Create: `apps/api/src/modules/sources/adminRoutes.ts`, `apps/api/src/sources.test.ts`
- Modify: `apps/api/src/server.ts` (mount at `/api/v1/admin/sources` behind `requireAuth, requireAdmin`), `apps/api/src/modules/news/adminRoutes.ts`

**Interfaces:**
- Produces: `GET /admin/sources` → `Source[]` ordered by name; `POST /admin/sources` (body: `name` 1–200, `kind`, `homepageUrl?` url, `language?`, `displayPolicy?`) → 201; `PATCH /admin/sources/:id` (partial) → 200; duplicate name → 409 (existing P2002 handler).
- Admin news create/update accept `sourceId?: uuid`, `originalUrl?: url`, `contentKind?`. When `sourceId` is given and `sourceName` is not, `sourceName` is set to the source's name.

- [ ] **Step 1: Write failing tests** `creates, lists and renames a source`, `rejects a duplicate source name with 409`, `students cannot manage sources (403)`, `admin news create with sourceId fills sourceName`.
- [ ] **Step 2: Run** `pnpm --filter @affairz/api exec vitest run src/sources.test.ts` — Expected: FAIL (404s).
- [ ] **Step 3: Implement** the router and the news-create change.
- [ ] **Step 4: Run** the same command — Expected: PASS; then `pnpm --filter @affairz/api test` all green.
- [ ] **Step 5: Commit** — `git commit -m "feat(api): source registry"`

---

### Task 3: Student-facing redaction, Mains display and publish rule

**Files:**
- Modify: `apps/api/src/lib/publicProjections.ts`, `apps/api/src/modules/news/routes.ts`, `apps/api/src/modules/bookmarks/routes.ts`, `apps/api/src/modules/practice/routes.ts`, `apps/api/src/modules/pyq/adminRoutes.ts`
- Test: `apps/api/src/regressions.test.ts` (extend)

**Interfaces:**
- Produces: `publicNewsSelect` — every `CurrentAffair` scalar students need (`id, headlineEn, headlineHi, summaryEn, summaryHi, contentEn, contentHi, importantFacts, category, contentKind, sourceName, sourceUrl, originalUrl, publishedAt`) plus `source: { select: { id, name, kind, homepageUrl, displayPolicy } }` and taxonomy. It excludes `sourceText`, `reviewedById`, `aiDrafted`, `retrievedAt`, status fields.
- `withLicensedText(article, sourceText)`: helper in `publicProjections.ts` returning the article plus `fullText: sourceText` only when `article.source?.displayPolicy === 'FULL_TEXT_LICENSED'`; `fullText` is absent otherwise. Detail route fetches `sourceText` separately and applies it.
- `publicPyqSelect` adds `marks`, `wordLimit`. `practicePyqSelect` unchanged; the practice `where` adds `format: { not: 'DESCRIPTIVE' }`, and posting an attempt for a descriptive question → 404.
- `POST /admin/pyqs/:id/publish` → 409 `{ message: 'Add the answer key before publishing' }` when `format !== 'DESCRIPTIVE'` and `correctOptionId` is null.

- [ ] **Step 1: Write failing tests**
  - `never returns sourceText for summary-with-link sources`: create a source (default policy), an article with `sourceText: 'Synthetic private text'`, publish, bookmark it; assert the string is absent from `JSON.stringify` of the list, detail and bookmark responses.
  - `returns fullText only for licensed sources`: same with `displayPolicy: 'FULL_TEXT_LICENSED'`; `detail.body.data.fullText === 'Synthetic private text'`, and the list still has no `sourceText` or `fullText`.
  - `excludes descriptive questions from practice and shows marks`: a published `DESCRIPTIVE` question with `marks: 8, wordLimit: 125` appears in `/pyqs/:id` with those values and not in `/practice/questions`.
  - `refuses to publish a multiple-choice question without an answer key`: create without `correctLabel`, publish → 409; a `DESCRIPTIVE` one without key → 200.
- [ ] **Step 2: Run** `pnpm --filter @affairz/api exec vitest run src/regressions.test.ts` — Expected: the 4 new tests FAIL.
- [ ] **Step 3: Implement.** Admin PYQ create/patch schemas accept `marks`, `wordLimit` and `format: 'DESCRIPTIVE'`. Admin news schema accepts `sourceText`.
- [ ] **Step 4: Run** the full API suite — Expected: all pass.
- [ ] **Step 5: Commit** — `git commit -m "feat(api): public news projection, licensed full text, Mains display"`

---

### Task 4: Import format v1 and staging

**Files:**
- Create: `apps/api/src/modules/imports/format.ts`, `contentHash.ts`, `stage.ts`, `adminRoutes.ts`; `apps/api/scripts/emit-import-schema.ts`; `docs/import-format-v1.schema.json`; `apps/api/src/imports.test.ts`
- Modify: `apps/api/package.json` (add `zod-to-json-schema`, script `"emit:schema": "tsx scripts/emit-import-schema.ts"`), `apps/api/src/server.ts` (mount `/api/v1/admin/imports` with `express.json({ limit: '10mb' })` before the global parser applies to it)

**Interfaces:**
- Produces `importDocumentSchema` (Zod, discriminated on `kind`):
  - Common: `formatVersion: z.literal(1)`, `toolVersion?: string`, `file?: { name: string; sha256: /^[a-f0-9]{64}$/ }`.
  - `kind: 'PYQ'`: `paper: { examCode: string (default 'UPPCS'), year: int 1990–2100, stage: 'PRELIMS'|'MAINS', paperCode: string, heldOn: ISO date, bookletSeries?: string, officialUrl?: url, answerKeyKind: 'PROVISIONAL'|'FINAL'|'NONE', answerKeySha256?: hex64 }`, `items: PyqItem[]` (1–500). `PyqItem = { questionNumber: int>0, pageNumber?: int>0, questionEn?: string, questionHi?: string, format: QuestionFormat, options: {label: 1–3 chars, textEn?: string, textHi?: string}[], answerLabel?: string, structuredData?: unknown, marks?: int>0, wordLimit?: int>0, extractionMethod: ExtractionMethod, extractionConfidence?: 0–1 }`. Refinements, each reporting `path: ['items', i, field]`: at least one of `questionEn`/`questionHi`; `DESCRIPTIVE` ⇒ no options and no `answerLabel`; other formats ⇒ 2–6 options with unique labels; `answerLabel` ∈ option labels.
  - `kind: 'ARTICLE'`: `source: { name: string }`, `items: ArticleItem[]` (1–200). `ArticleItem = { headlineEn: 1–300, headlineHi?, summaryEn: min 1, summaryHi?, contentEn: min 1, contentHi?, importantFacts?: string[], contentKind: ContentKind, originalUrl: url, publishedAt: ISO datetime, retrievedAt: ISO datetime, sourceText?: string, suggestedSubjects?: string[], suggestedTopics?: string[], aiDrafted: boolean }`.
- `contentHash(text: string): string` — NFKC normalise, lower-case, strip punctuation and the leading question number, collapse whitespace, SHA-256 hex. A PYQ's hash uses `questionEn ?? questionHi`.
- `stageImport(doc, userId): Promise<{ batch: ImportBatch; flaggedDuplicates: number }>` — one transaction; ARTICLE kind: `source.name` must match an existing `Source` case-insensitively, else 400 `Unknown source "<name>"`; PYQ kind: sets `duplicateOfQuestionId` when a `PYQQuestion` with the same `contentHash` exists.
- HTTP: `POST /admin/imports` (body = document) → 201 `{ batch, flaggedDuplicates }`; `GET /admin/imports` → batches newest first with per-status counts; `GET /admin/imports/:batchId/items?status=` → items ordered by `position`.
- `pnpm --filter @affairz/api emit:schema` writes `docs/import-format-v1.schema.json` from `importDocumentSchema`.

- [ ] **Step 1: Write failing tests** in `imports.test.ts`: `stages a PYQ document as pending items`; `rejects an answer label that is not an option (400, issue path items.0.answerLabel)`; `rejects a Mains item with options (400, items.0.options)`; `rejects an article import for an unknown source`; `flags an item whose text matches an existing question`; `contentHash ignores numbering, case and punctuation` (`contentHash('12. What is X?') === contentHash('what is x')`); `committed JSON Schema matches the Zod schema` (generate in memory, `toEqual` the parsed file).
- [ ] **Step 2: Run** `pnpm --filter @affairz/api exec vitest run src/imports.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** the files listed; run `pnpm --filter @affairz/api emit:schema`.
- [ ] **Step 4: Run** the test file, then the full API suite — Expected: PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(api): import format v1 and staging"`

---

### Task 5: Approve and reject

**Files:**
- Create: `apps/api/src/modules/imports/approve.ts`; extend `apps/api/src/imports.test.ts`
- Modify: `apps/api/src/modules/imports/adminRoutes.ts`

**Interfaces:**
- `approveItem(itemId, reviewerId, input: { payload?: PyqItem | ArticleItem; subjectId?: uuid; topicId?: uuid; subjectIds?: uuid[]; topicIds?: uuid[]; examinationIds?: uuid[] }): Promise<{ recordId: string }>`
  - Runs in one transaction that re-reads the item `FOR UPDATE` (`tx.$queryRaw`). Status not `PENDING` → error `statusCode 409`.
  - `payload`, if given, replaces the stored one and is re-validated with the item schema.
  - PYQ: requires `subjectId` (400 `Subject is required`) and a non-empty `questionEn` (400 `English text is required`). Upserts `PYQPaper` on `(examinationId of examCode, year, paperName)`, with `paperName = "<Prelims|Mains> <paperCode>"` and the paper fields copied. Creates the question with options, `correctOptionId` from `answerLabel`, `sourceDocument = file.name`, provenance fields, `contentHash`, `verificationStatus VERIFIED`, `publicationStatus DRAFT`, `reviewedById`, `reviewedAt`, `originalLanguage = HI` when only Hindi was extracted.
  - ARTICLE: creates `CurrentAffair` with `sourceId`, `sourceName = source.name`, `sourceUrl = originalUrl`, relations from `subjectIds/topicIds/examinationIds` (default UPPCS), `status VERIFIED`, `publicationStatus DRAFT`, provenance fields.
  - Marks the item `APPROVED` with `createdRecordId`, reviewer and time.
- `rejectItem(itemId, reviewerId, note: string (1–500))` → `REJECTED`; non-pending → 409.
- HTTP: `POST /admin/imports/items/:itemId/approve` → 200 `{ recordId }`; `POST /admin/imports/items/:itemId/reject` → 200.

- [ ] **Step 1: Write failing tests**: `approving a PYQ item creates a verified draft question with provenance`, asserting `reviewedById`, `extractionMethod`, `pageNumber`, `correctOption.label === answerLabel`, paper `stage`/`heldOn`/`fileSha256`; `approving twice returns 409 and creates one record` (fire two approvals with `Promise.all`, expect statuses `[200, 409]` in any order, count questions by `contentHash` = 1); `a Hindi-only item cannot be approved until English text is supplied` (400, then 200 with `payload.questionEn`); `approval requires a subject`; `approving an article creates a draft linked to its source and keeps sourceText private`; `reject records the note and blocks later approval (409)`.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the full API suite — Expected: PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(api): approve and reject imported items"`

---

### Task 6: Judgments, evaluation export and runs

**Files:**
- Create: `apps/api/src/modules/eval/adminRoutes.ts`, `apps/api/src/eval.test.ts`
- Modify: `apps/api/src/modules/mappings/routes.ts`, `apps/api/src/server.ts` (mount `/api/v1/admin/eval`, 10 MB JSON limit)

**Interfaces:**
- Mapping create upserts `EvalJudgment` with `label = relevanceStrength`; mapping update with a new strength updates it; mapping delete deletes the judgment.
- `PUT /admin/eval/judgments` body `{ currentAffairId, pyqQuestionId, label, note? }` → upsert. `NOT_RELATED` also deletes any mapping for the pair. `GET /admin/eval/judgments?currentAffairId=` → list.
- `GET /admin/eval/export` → `{ articles: { id, publishedAt, contentKind, subjectIds, topicIds, text }[], questions: { id, stage, year, heldOn, paperCode, format, subjectId, topicId, textEn, textHi }[], judgments: { currentAffairId, pyqQuestionId, label }[] }`. Only `VERIFIED` records. An article's `text` = headline + summary + content + `sourceText`, both languages, joined by newlines. A question's text includes option texts.
- `POST /admin/eval/runs` body `{ kind, method, params, gitSha?, datasetSummary, metrics, misses: object[] (≤ 2000) }` → 201 `{ id }`. `GET /admin/eval/runs?kind=` → newest first without misses. `GET /admin/eval/runs/:id` → run with misses.

- [ ] **Step 1: Write failing tests**: `creating a mapping records a judgment with its strength`; `marking not related removes the mapping`; `export includes verified items only and private text for admins`; `stores a run and returns its misses`; `students get 403 on eval routes`.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the full API suite — Expected: PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(api): judgments, evaluation export and runs"`

---

### Task 7: Admin web — sources, article source picker, student display

**Files:**
- Create: `apps/web/src/pages/admin/SourcesDesk.tsx`
- Modify: `apps/web/src/pages/Admin.tsx` (tabs `sources`, `review`, `evaluation`, the last two filled by Tasks 8–9), `apps/web/src/pages/AdminNewsDesk.tsx` (required source dropdown, content kind, original URL, private source text textarea), `apps/web/src/pages/NewsDetail.tsx`, `apps/web/src/pages/PyqDetail.tsx`, `apps/web/src/pages/Pyqs.tsx`, `apps/web/src/pages/AdminPyqDesk.tsx` (format `DESCRIPTIVE` hides options and shows marks/word limit), `tests/e2e/authenticated.spec.ts`

**Interfaces:**
- Consumes: Task 2 and Task 3 routes and response shapes.
- Student copy, exact: article button `Read the original at {source.name}` linking `originalUrl ?? sourceUrl` with `target="_blank" rel="noopener noreferrer"`; licensed full text under the heading `Full text`; Mains metadata `Mains · {marks} marks · {wordLimit} words`.

- [ ] **Step 1: Write the failing e2e step** in `authenticated.spec.ts`: before creating the article, the admin opens the Sources tab and creates `E2E Source {stamp}`, then picks it in the article form. The student article view shows a link named `Read the original at E2E Source {stamp}`.
- [ ] **Step 2: Run** `pnpm test:e2e --trace off --project authenticated` — Expected: FAIL (no Sources tab).
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `pnpm test:e2e --trace off`, `pnpm typecheck`, `pnpm lint` — Expected: all 10 browser tests pass; clean.
- [ ] **Step 5: Commit** — `git commit -m "feat(web): sources desk, source links and Mains display"`

---

### Task 8: Admin web — review queue

**Files:**
- Create: `apps/web/src/pages/admin/ReviewQueue.tsx`, `tests/e2e/fixtures/synthetic-pyq-import.json`
- Modify: `apps/web/src/pages/Admin.tsx`, `tests/e2e/authenticated.spec.ts`

**Interfaces:**
- Consumes: Task 4–5 routes.
- Behaviour: upload a `.json` file (read in the browser, POSTed as the body); list batches with pending/approved/rejected counts; per item, show the fields with provenance (file, page, method, confidence %) and editable inputs for every payload field. Show an `AI` badge when `extractionMethod === 'AI'` or `aiDrafted`, and a `Possible duplicate` badge linking `/pyqs/{duplicateOfQuestionId}` when that is set. Subject select (required for PYQ), topic select; `Approve` and `Reject` (reject asks for a reason). Server errors are shown inline next to the item.

- [ ] **Step 1: Write the failing e2e test** `admin imports and approves a synthetic PYQ`: upload the fixture (two `Synthetic` questions, one Hindi-only), approve the first after choosing a subject, and see `Approved`. Approving the Hindi-only one shows `English text is required`; after typing English text it succeeds.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the e2e suite, typecheck and lint — Expected: PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(web): import review queue"`

---

### Task 9: Admin web — evaluation desk and "not related"

**Files:**
- Create: `apps/web/src/pages/admin/EvaluationDesk.tsx`
- Modify: `apps/web/src/pages/MappingDesk.tsx`, `apps/web/src/pages/Admin.tsx`, `tests/e2e/authenticated.spec.ts`

**Interfaces:**
- Consumes: Task 6 routes. The run `metrics` JSON is rendered as a key/value table: numbers to 3 decimals, rates as percentages. Misses render as a table of `detail` keys. Backtest runs show per-year rows, with `untestable` years greyed and their `reason`.
- The mapping desk gets a `Not related` button per candidate PYQ calling `PUT /admin/eval/judgments`; judged pairs show their label.

- [ ] **Step 1: Write the failing e2e step**: after mapping, the admin marks a second PYQ `Not related`, sees the label, and opens the Evaluation tab, which shows `No evaluation runs yet`.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the e2e suite, typecheck and lint — Expected: PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(web): evaluation desk and negative judgments"`

---

### Task 10: Python toolkit foundation and `affairz import`

**Files:**
- Create: `tools/pyproject.toml` (package `affairz-tools`, `requires-python >=3.12`, script `affairz = affairz_tools.cli:app`, extras `ai = [google-genai]`, `dev = [pytest, fpdf2]`), `tools/README.md`, `tools/affairz_tools/{__init__,cli,config,schema,api_client,hashing}.py`, `tools/tests/test_schema.py`, `tools/tests/test_api_client.py`
- Modify: root `package.json` (`"test:tools": "cd tools && python -m pytest -q"`), `.gitignore` (`tools/.venv/`, `__pycache__/`)

**Interfaces:**
- `config.Settings` (frozen dataclass) via `load_settings() -> Settings` from the env names in Global Constraints.
- `schema.validate_document(doc: dict) -> list[str]` — validates against `docs/import-format-v1.schema.json` (located relative to the package's repo root) and returns readable `"items.3.answerLabel: ..."` messages; empty list = valid.
- `hashing.sha256_file(path: Path) -> str`.
- `api_client.AffairzClient(settings)`, with `post_import(doc) -> dict`, `export() -> dict`, `post_run(run: dict) -> str`, `list_subjects() -> list[dict]`. Raises `ApiError(status, message)` on non-2xx.
- CLI: `affairz import FILE` validates (printing errors and exiting 1 if invalid), uploads, and prints the batch id and duplicate count.
- `csv_import.pyq_csv_to_document(csv_path: Path, paper: dict) -> dict` (file `tools/affairz_tools/csv_import.py`) — UTF-8 CSV with header `question_number,page_number,format,question_en,question_hi,option_a_en,option_a_hi,option_b_en,option_b_hi,option_c_en,option_c_hi,option_d_en,option_d_hi,answer,marks,word_limit`. Empty option columns are skipped; rows get `extractionMethod='MANUAL'`. CLI: `affairz pyq from-csv CSV --year --stage --paper-code --held-on -o OUT.json`. A CSV import is a PYQ import only (spec).

- [ ] **Step 1: Write failing tests**: `test_valid_minimal_pyq_document`, `test_reports_item_path_for_bad_answer_label`, `test_client_raises_api_error_with_message` (use `httpx.MockTransport`), `test_csv_row_with_hindi_options_becomes_valid_item`, `test_csv_mains_row_has_no_options`.
- [ ] **Step 2: Run** `cd tools && python -m pytest -q` — Expected: FAIL (import errors).
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — Expected: PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(tools): python toolkit foundation and import command"`

---

### Task 11: PYQ extraction from PDFs

**Files:**
- Create: `tools/affairz_tools/pdf/{text,ocr}.py`, `tools/affairz_tools/pyq/{parse,bilingual,answer_key,build}.py`, `tools/tests/test_pyq_parse.py`, `tools/tests/test_bilingual.py`, `tools/tests/test_answer_key.py`, `tools/tests/test_pdf_text.py`
- Modify: `tools/affairz_tools/cli.py`

**Interfaces:**
- `pdf.text.page_texts(pdf: Path, ocr: bool = True, min_chars: int = 40) -> list[PageText]`, with `PageText(number: int, text: str, method: Literal['PDF_TEXT','OCR'])`. Uses `pypdf`; pages under `min_chars` go to `pdf.ocr.ocr_page(pdf, number, lang='hin+eng') -> str` (`pdf2image` + `pytesseract`). When Tesseract is missing, OCR raises `OcrUnavailable` with an install hint.
- `pyq.bilingual.split_languages(block: str) -> tuple[str | None, str | None]` — line-wise; a line is Hindi when ≥ 30% of its letters are Devanagari (U+0900–U+097F). Returns `(hindi, english)`, joined and stripped; `None` when empty.
- `pyq.parse.parse_prelims(pages: list[PageText]) -> list[ParsedQuestion]` and `parse_mains(pages) -> list[ParsedQuestion]`. `ParsedQuestion(number, page, question_en, question_hi, options: list[ParsedOption], marks, word_limit, method, confidence)`. Question starts match `^\s*(\d{1,3})[.)]\s` at line start; options match `^\s*\(?([a-dA-D])[.)]\s`; mains marks and limits match `(\d+)\s*(?:marks|अंक)` and `(\d+)\s*(?:words|शब्द)`. Confidence starts at 1.0, ×0.7 if OCR, ×0.5 if the option count ≠ 4 (Prelims), ×0.6 if either language is missing; rounded to 2 dp.
- `pyq.answer_key.parse_answer_key(pages) -> dict[int, str]` — pairs `question number → label` in "1 (c)", "1-c" and "1. C" styles; label upper-cased.
- `pyq.build.build_document(questions, paper: dict, file: Path, key: dict[int,str] | None) -> dict` — an import v1 `PYQ` document; Prelims format `SINGLE_CORRECT` (the reviewer reclassifies), Mains `DESCRIPTIVE`; sets `answerLabel` from the key; never invents a missing answer.
- CLI: `affairz pyq extract PDF --year --stage --paper-code --held-on [--series] [--answer-key PDF] [--key-kind] [--extractor text|ai] -o OUT.json`, then `validate_document`, failing on schema errors.

- [ ] **Step 1: Write failing tests** with synthetic text: `test_parses_four_option_prelims_question`; `test_splits_hindi_and_english_lines` (`"१. संश्लेषित प्रश्न?\nSynthetic question?"` → both parts); `test_confidence_drops_for_missing_language_and_ocr` (OCR + Hindi-only = `0.42`); `test_parses_mains_marks_and_word_limit` (`"(8 marks, 125 words)"` → 8, 125); `test_answer_key_styles` (`"1 (c)\n2-b\n3. D"` → `{1:'C',2:'B',3:'D'}`); `test_build_document_validates_and_never_invents_answers`; `test_page_texts_reads_generated_pdf` (fpdf2 makes a 2-page English PDF; `method == 'PDF_TEXT'`); `test_ocr_unavailable_raises_clear_error` (monkeypatch `shutil.which('tesseract')` → None).
- [ ] **Step 2: Run** `cd tools && python -m pytest -q` — Expected: new tests FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — Expected: PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(tools): PYQ and answer-key extraction"`

---

### Task 12: Evaluation — BM25, linking, backtest

**Files:**
- Create: `tools/affairz_tools/evaluation/{tokenize,bm25,metrics,linking,backtest,export}.py`, `tools/tests/test_metrics.py`, `tools/tests/test_linking.py`, `tools/tests/test_backtest.py`
- Modify: `tools/affairz_tools/cli.py`

**Interfaces:**
- `tokenize.tokens(text: str) -> list[str]` — NFKC, lower-case, split on non-word characters (Devanagari kept), drop tokens shorter than 2 characters and a small built-in English and Hindi stop-word list.
- `bm25.Bm25Index(docs: dict[str, str], k1=1.5, b=0.75)` with `.rank(query: str) -> list[tuple[str, float]]`, descending, ties broken by id.
- `metrics`: `recall_at_k(ranked: list[str], relevant: set[str], k) -> float`; `reciprocal_rank(ranked, relevant) -> float`; `ndcg_at_k(ranked, gains: dict[str,int], k) -> float` with gains HIGH=3, MEDIUM=2, LOW=1; `precision_at_k`; `roc_auc(scores: list[float], labels: list[bool]) -> float | None` (None when one class is absent; ties count 0.5).
- `linking.run_linking(export: dict) -> RunResult` — articles with ≥ 1 positive judgment; ranks all questions; metrics `recall@5`, `recall@10`, `mrr`, `ndcg@10` (means) and `articles_evaluated`. Misses: each relevant question outside the top 10, with its rank and score.
- `backtest.run_backtest(export: dict, year: int, stage: str, method: Literal['bm25','frequency']) -> BacktestResult` — history = questions of `stage` with `year < Y`; candidates = articles with `heldOn_Y - 365d <= publishedAt < heldOn_Y`. Under 20 candidates → `status='untestable'`, `reason='only N editorials before the exam'`. `bm25` score = sum of the top 5 BM25 scores of the article against history. `frequency` score = number of distinct history years with a question sharing one of the article's subjects. Positive = the article has a non-`NOT_RELATED` judgment with a question from year Y's paper of that stage. Metrics: `precision@5`, `precision@10`, `coverage@10` (share of Y's judged-related questions linked to a top-10 article), `auc`, `candidates`, `positives`.
- `RunResult`/`BacktestResult` serialise to the `POST /admin/eval/runs` body (`gitSha` from `git rev-parse HEAD`, when available).
- CLI: `affairz eval linking [--dry-run]`; `affairz eval backtest --stage PRELIMS|MAINS --year Y [--year ...] --method bm25|frequency [--dry-run]` posts one run whose `metrics.years` holds a row per year. `--dry-run` prints instead of posting.

- [ ] **Step 1: Write failing tests**: hand-computed metric cases (`recall_at_k(['a','b','c'],{'c','d'},2) == 0.0`, `reciprocal_rank(['x','y'],{'y'}) == 0.5`, `roc_auc([0.9,0.1],[True,False]) == 1.0`, `roc_auc([1,1],[True,True]) is None`); `test_linking_finds_shared_vocabulary` (synthetic export with three questions, one sharing rare words with the article → rank 1); `test_backtest_untestable_below_minimum` (19 candidates); `test_backtest_excludes_exam_day_articles`; `test_backtest_frequency_counts_distinct_years`.
- [ ] **Step 2: Run** `cd tools && python -m pytest -q` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — Expected: PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(tools): BM25 linking evaluation and predictability backtest"`

---

### Task 13: AI providers, article drafting and AI extraction

**Files:**
- Create: `tools/affairz_tools/ai/{base,gemini,registry}.py`, `tools/affairz_tools/article/draft.py`, `tools/tests/test_ai_registry.py`, `tools/tests/test_article_draft.py`
- Modify: `tools/affairz_tools/cli.py`, `tools/affairz_tools/pyq/build.py` (accept AI-extracted questions)

**Interfaces:**
- `ai.base.AiProvider` (Protocol): `name: str`; `extract_questions(page_image_png: bytes, stage: str) -> list[dict]` (raw question dicts in the `PyqItem` shape, without method/confidence); `draft_article(text: str, source_name: str, subjects: list[str]) -> dict` with keys `headlineEn, headlineHi, summaryEn, summaryHi, contentEn, contentHi, importantFacts, suggestedSubjects, suggestedTopics`.
- `ai.registry.get_provider(settings) -> AiProvider | None` — `none` → None; `gemini` without `GEMINI_API_KEY` → `ConfigError("GEMINI_API_KEY is not set")`; unknown name → `ConfigError` listing valid names.
- `ai.gemini.GeminiProvider` uses `google-genai` with JSON-schema-constrained output. The prompts require the model to rewrite in its own words, never copy sentences from the source, and leave fields empty rather than guess. Imported lazily, so the base install works without the `ai` extra.
- `article.draft.build_article_item(text: str, *, source_name, original_url, published_at, retrieved_at, content_kind, provider: AiProvider | None, subjects: list[str]) -> dict`. With a provider: the provider's fields, `aiDrafted=True`, `sourceText=text`. Without: `headlineEn` from the first line, `summaryEn` and `contentEn` = `"TODO: write summary"` placeholders, `aiDrafted=False`, `sourceText=text`. The placeholder is visible to the reviewer and fails publication review by eye; it never reaches students because approval creates drafts.
- AI-extracted PYQ items get `extractionMethod='AI'`, `extractionConfidence=None`.
- CLI: `affairz article draft FILE... --source NAME --url URL --published-at ISO [--kind EDITORIAL] -o OUT.json` (HTML is converted to text by stripping tags). `affairz pyq extract ... --extractor ai` renders pages with `pdf2image` and calls the provider.

- [ ] **Step 1: Write failing tests** using a `FakeProvider`: `test_registry_none_returns_none`; `test_gemini_without_key_raises`; `test_draft_with_provider_marks_ai_and_keeps_source_private_text`; `test_draft_without_provider_uses_placeholders`; `test_ai_extracted_items_are_marked_ai`.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — Expected: PASS. Live Gemini calls are not part of the test suite.
- [ ] **Step 5: Commit** — `git commit -m "feat(tools): AI provider interface, Gemini, article drafting"`

---

### Task 14: Documentation and full verification

**Files:**
- Modify: `tools/README.md` (install with `pip install -e "tools[dev]"`, add `[ai]` for Gemini, Tesseract with Hindi data, env vars, a worked flow: download PDFs to `data/` → extract → review → evaluate), `docs/ARCHITECTURE.md` (toolkit, import flow, evaluation), `docs/DATABASE_DESIGN.md` (new models), `docs/DECISIONS.md` (Python toolkit; no student score until it beats the baselines), `DAY_2_HANDOFF.md` (Phase 1 status, the next step: load real data, then Phase 2 embeddings compared against these baselines)

- [ ] **Step 1: Write the docs.**
- [ ] **Step 2: Run the full validation**: `pnpm typecheck && pnpm lint && pnpm build && pnpm test && pnpm test:e2e --trace off && pnpm test:tools && pnpm exec prisma migrate status`. Expected: all pass; "Database schema is up to date".
- [ ] **Step 3: Commit** — `git commit -m "docs: Phase 1 toolkit, import and evaluation guide"`

---

## Plan decisions (beyond the spec)

- `ImportItemStatus` has no `DUPLICATE` value. Duplicates are flagged with `duplicateOfQuestionId`, and the reviewer approves or rejects them. This keeps one decision per item.
- `CurrentAffair.sourceId` stays optional in the API, so existing rows and clients keep working. The admin form requires it and imports always set it.
- The import Zod schema lives in the API, not `packages/validation`: that package builds ESM, which the CommonJS API can't import without new build plumbing. Python reads the generated JSON Schema.
- Deleting a mapping also deletes its judgment, so a removed link doesn't linger as a positive label.
