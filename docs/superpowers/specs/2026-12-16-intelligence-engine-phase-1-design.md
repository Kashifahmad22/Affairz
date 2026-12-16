# Intelligence Engine — Phase 1 design: verified dataset, ingestion and measurement

Status: draft for approval · 2026-12-16 · product owner's answers incorporated

## Intent

Affairz exists to tell a UPPCS aspirant how likely a current-affairs topic is to be asked, by linking newspaper editorials and other current-affairs sources to 10–15 years of UPPCS previous-year questions (PYQs). The end state uses embeddings (RAG) to link each editorial to similar PYQs and turn that into a predictability signal shown to students.

The order is fixed by the product owner:

1. Editorials and other current-affairs sources.
2. PYQs for the last 10–15 years, from the official UPPSC site.
3. Embedding-based linking and a predictability score.

Phase 1 delivers the first two steps and the means to measure the third honestly. It does not deliver embeddings or a student-facing score. A predictability number shown to students is a claim; Phase 1 builds the dataset and the test that a score must pass before it is allowed to make that claim.

## Goals

1. **Sources.** A registry of every source (newspapers' editorial pages, other current-affairs sources, the UPPSC site). Each current affair and each PYQ paper points to its source.
2. **Provenance and review.** Every item records where it came from (file, page, URL, retrieval date), how it was extracted (manual, PDF text, OCR, AI), and who reviewed it and when.
3. **Ingestion with human review.** Bulk content enters through one documented import format into a staging area. Nothing reaches the live tables until an admin approves it in a review queue.
4. **Python toolkit** (`tools/`): extract PYQs and answer keys from official PDFs (text layer, OCR for scanned Hindi), draft editorial imports, call AI providers, and run evaluations.
5. **AI integration.** A provider interface with Gemini as the first implementation, usable for PDF extraction and for drafting editorial summaries, translations, key facts and subject/topic suggestions. Off unless configured. Everything AI-produced is marked as such and must be reviewed.
6. **Measurement.**
   - **Linking evaluation:** given an editorial, how well does a method rank the PYQs a human judged related?
   - **Predictability backtest:** for a past exam year, would a score computed only from earlier data have ranked highly the editorials whose topics actually appeared in that year's paper?
   - A **keyword baseline** (BM25) runs both, so Phase 2 embeddings have a number to beat.
7. **Results are visible.** Evaluation runs and their misses are stored and shown in the admin area.

## Non-goals (Phase 1)

- Embeddings, pgvector, any vector store, or RAG.
- Any predictability number or label shown to students.
- Automated crawling of newspaper sites. Editorials enter by an admin saving the article (text or HTML) and running the draft command, or by the existing CMS form.
- Practice, answer-writing or evaluation for Mains questions. Mains questions are imported, reviewed, browsed and linked in Phase 1, not practised.
- Migrating auth from bearer tokens to cookies.

## Anti-goals (failure even if it works)

- A percentage or "likely to come" label reaching students without passing the backtest.
- AI-extracted or AI-drafted content going live without a named human approving it.
- Republishing a newspaper's full editorial where the source's policy is "summary with link".
- Answer keys or private source text leaking through any student-facing route (Phase 0's `publicPyqSelect` rule extends to new fields).
- Invented questions, editorials, answers or labels in the real dataset. Test fixtures are clearly synthetic and live only in tests.

## Scope decisions by the product owner

- **Prelims and Mains.** Both stages are in scope. Prelims General Studies is multiple choice; Mains is descriptive (no options, no answer key). CSAT (Prelims Paper II) is out of scope, as an aptitude paper unrelated to current affairs.
- **Editorials are provided by the product owner.** The product owner fetches editorials and names their sources; those are the source of truth for current affairs. Phase 1 does not crawl sites.
- **History depends on what is provided.** The backtest runs on whatever dated editorials exist. If editorials dated before past exams are provided, past years can be tested at once. Otherwise the first testable year is the first exam held after collection began. The linking evaluation works from day one.

## Constraints

- Existing stack: Express + Prisma + PostgreSQL API, React admin and student web app, pnpm monorepo. Prisma migrations are append-only; the four existing migrations are not edited.
- Bilingual content. UPPSC papers are Hindi/English PDFs, some scanned. PostgreSQL full-text search has no Hindi configuration, so Hindi matching uses plain tokens.
- The cloud development environment cannot reach the UPPSC site. PDFs are downloaded by a person and placed in a local `data/` folder, which is git-ignored; the database stores each file's name and SHA-256 hash.
- Copyright: students see Affairz's summary, key facts and a prominent link to the original. Full source text is stored for matching only and is never returned by student routes, unless that source's policy is `FULL_TEXT_LICENSED`.
- AI keys live only in environment variables of the Python toolkit, never in the web app or the repository.

## Approaches considered

- **A. Everything in the TypeScript app.** One language. Rejected: JavaScript OCR and multilingual embedding tools are weak for scanned Devanagari, which is most of the hard input.
- **B. TypeScript app plus a Python toolkit (chosen).** The Node app owns data, review, provenance and stored results; Python does extraction, OCR, AI calls, BM25 and backtests, and later embeddings. They meet at a versioned JSON import format and the admin API. Cost: two languages.
- **C. AI-first extraction.** Fast and good with messy scans, but per-page cost and confidently wrong text. Chosen as an optional provider inside B, not as the foundation.

The product owner picked **B with Gemini or other AI integration**.

## Design

### Data model additions (one new migration)

**Source**: `name`, `kind` (`NEWSPAPER_EDITORIAL`, `NEWS_REPORT`, `GOVERNMENT`, `MAGAZINE`, `OFFICIAL_COMMISSION`, `OTHER`), `homepageUrl`, `language`, `displayPolicy` (`SUMMARY_WITH_LINK` default, `FULL_TEXT_LICENSED`), `active`.

**CurrentAffair** gains: `sourceId` (required for new records; the existing `sourceName` stays for old rows), `originalUrl`, `retrievedAt`, `sourceText` (private full text), `contentKind` (`EDITORIAL`, `NEWS`, `EXPLAINER`), `reviewedById`, `reviewedAt`, `aiDrafted` (boolean).

**PYQPaper** gains: `sourceId` (UPPSC), `stage` (`PRELIMS`, `MAINS`), `paperCode` (e.g. `GS-I`; Mains papers include the GS papers and the UP-specific GS papers), `heldOn` (exam date, used by the backtest window), `bookletSeries` (UPPSC prints shuffled series; one series is used consistently per paper), `fileName`, `fileSha256`, `officialUrl`, `answerKeyKind` (`PROVISIONAL`, `FINAL`, `NONE`), `answerKeyFileSha256`.

**PYQQuestion** gains: `marks` and `wordLimit` (Mains), `pageNumber`, `extractionMethod` (`MANUAL`, `PDF_TEXT`, `OCR`, `AI`), `extractionConfidence` (0–1), `reviewedById`, `reviewedAt`, `contentHash` (normalised text hash, for duplicate detection).

**QuestionFormat** gains `DESCRIPTIVE`, used for Mains: no options and no answer key. Student practice routes exclude `DESCRIPTIVE` questions; the PYQ library and article pages show them with marks and word limit.

**ImportBatch**: `kind` (`PYQ`, `ARTICLE`), `formatVersion`, `fileName`, `fileSha256`, `createdById`, `toolVersion`, counts, `createdAt`.
**ImportItem**: `batchId`, `payload` (JSON as submitted), `status` (`PENDING`, `APPROVED`, `REJECTED`, `DUPLICATE`), `duplicateOfId`, `reviewNote`, `reviewedById`, `reviewedAt`, `createdRecordId`.

**EvalJudgment**: `currentAffairId`, `pyqQuestionId`, `label` (`HIGH`, `MEDIUM`, `LOW`, `NOT_RELATED`), `judgedById`, `judgedAt`, `note`. Creating a news–PYQ mapping in the admin desk also records a judgment, so existing linking work counts as labels. Negatives come only from judgments.

**EvalRun**: `kind` (`LINKING`, `BACKTEST`), `method` (e.g. `bm25-v1`), `params` (JSON), `gitSha`, `datasetSummary` (counts, years), `metrics` (JSON), `createdAt`. **EvalMiss**: `runId`, `detail` (JSON: what was expected, what ranked instead, scores).

### Import format v1

A JSON document `{ formatVersion: 1, kind, source, items: [...] }`, specified as a JSON Schema in `docs/import-format-v1.schema.json` and validated by Zod in the API and by the Python toolkit before upload. PYQ items carry year, paper, question number, page, Hindi and English text, options, format, structured data, answer label (from the key), extraction method and confidence. Article items carry source, URL, published date, retrieved date, private source text, drafted summary, facts, suggested subject/topic names, and `aiDrafted`. CSV is accepted for PYQs only, converted to the same JSON by the toolkit.

### Review queue (admin web)

- Upload an import file, or receive one from the toolkit over the admin API.
- Queue lists pending items per batch. Each item shows the extracted fields next to its provenance: file, page and extraction method for PYQs; source and link for articles. AI-produced fields are badged. Items are flagged when their `contentHash` matches an existing question.
- Approve creates the live record as `VERIFIED`, publication `DRAFT`, with reviewer and time recorded; publishing stays a separate step, as today. Approve with edits is allowed. Reject needs a reason.
- A multiple-choice item without an answer key can be approved but cannot be published. Descriptive (Mains) items need no key.

### Python toolkit (`tools/`)

A Python 3.12+ package with a single CLI, `affairz`:

- `affairz pyq extract <pdf> --year --paper --series` reads the text layer, falls back to Tesseract OCR (`hin+eng`) for pages without text, splits questions and options (Prelims) or questions with marks and word limits (Mains), pairs the Hindi and English versions, and writes import JSON with page numbers and confidence. `--extractor ai` uses the configured AI provider instead.
- `affairz pyq answer-key <pdf> --series` parses the key and merges it into an import file by question number.
- `affairz article draft <file-or-url> --source` turns a saved editorial into an article import item; with an AI provider configured it drafts the summary, Hindi translation, key facts and topic suggestions.
- `affairz import <file>` validates, then uploads to the admin API using an admin token from the environment.
- `affairz eval linking` and `affairz eval backtest --year Y` pull verified data through a read-only admin export endpoint, run a method (`bm25` in Phase 1), and post an `EvalRun` with misses.
- The AI provider interface (`extract_page`, `draft_article`) has a Gemini implementation first; providers are selected by `AI_PROVIDER` and keyed by provider-specific environment variables.

### Measurement definitions

- **Linking:** for each editorial with at least one positive judgment, rank all verified PYQs. Report recall@5, recall@10, MRR and nDCG@10, with HIGH/MEDIUM/LOW as graded relevance. Misses list relevant PYQs outside the top 10.
- **Backtest for year Y** (Prelims and Mains reported separately and combined): history = PYQs from papers held before year Y; candidates = editorials published in the 12 months before Y's `heldOn` (the stage's own exam date). A year is skipped, and reported as untestable, when fewer than a minimum number of candidate editorials exist (the builder sets the number). A method scores each candidate using only history. Ground truth = the Y-paper questions a human judged related to each candidate. Report how many of Y's related questions are covered by the top-k candidates, precision@k, and ROC AUC, against a naive baseline (how often the candidate's subject/topic appeared in the history). Years are held out one at a time, never shuffled.
- A method may feed a student-facing score in Phase 2 only if it beats the BM25 and frequency baselines on the backtest across several held-out years. That bar is set with the product owner when results exist.

### Admin pages

- Sources: list, create and edit.
- Review queue: as above.
- Evaluation: runs over time, metrics per run, and the misses for each run.
- The mapping desk gains a "not related" action that records a negative judgment.

## Calls made by the designer (check these)

- One admin's approval is enough to verify an item; the reviewer and time are recorded. A second-reviewer step can be added later.
- A PYQ needs a subject to be approved (the topic is optional), so the frequency baseline has something to count.
- Official PDFs stay out of git; only their names and hashes are stored.
- AI calls happen only in the Python toolkit, never from the API or browser.

## Left to the builder

Library choices within the stack (PDF and OCR libraries, the BM25 implementation, the CLI framework); question-splitting heuristics; UI layout following the existing admin pages; the exact JSON Schema; endpoint names; test fixtures (synthetic only); how the toolkit is installed (the `uv` or `pip` project layout).
