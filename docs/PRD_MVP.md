# Affairz MVP — Product Requirements Document (PRD)

Status: draft for owner review · Owner: product owner · Replaces the 11-line `docs/PRODUCT_REQUIREMENTS.md` (kept as a pointer).
Companion documents: `docs/SOP.md` (how the daily operation runs), `docs/DEVELOPMENT_ROADMAP.md`, `docs/ARCHITECTURE.md`.

Legend used throughout: **[BUILT]** exists in the repository today, **[PARTIAL]** foundation exists, **[NEW]** must be built, **[ASSUMPTION]** a number or choice I made that the owner should confirm.

---

## 1. Vision and the problem

Aspirants for UPPCS and other State PCS exams get current affairs from institute weekly magazines, weekly editorial compilations and newspaper editorials. These are scattered, long and in-depth, so a student cannot see the whole picture or know what is exam-relevant.

**Affairz is one organised place for exam-oriented current affairs.** Every day the student sees what happened, in short, then practises it the way the commission asks it. The differentiator (the USP) is that practice is shaped by the commission's own history: we mine 10–15 years of PYQs for how current affairs is asked (statement-wise MCQs, match the following, and so on) and for which kinds of topics it is asked from, and we generate practice material in those formats.

One-line promise: *"Today's current affairs, in 10 minutes, practised in the way the exam asks."*

## 2. Users

| User | Need | Notes |
|---|---|---|
| Aspirant (primary) | Daily short notes, flashcards, quizzes, revision, the link between a news item and past questions | Mobile-first, Hindi + English, often low bandwidth |
| Content editor / reviewer (internal) | Review everything AI drafts before it is live; fix and publish quickly | The real bottleneck of the product (see §10) |
| Admin / owner | Provide sources, control what goes live, see quality metrics | Provides the "source of truth" |

Exams: **UPPCS first** (Prelims GS and Mains). "State Board PCS" (other state commissions) comes after UPPCS is working; the data model already supports several examinations, but each new commission needs its own PYQ set and pattern profile, so it is a content project, not a switch.

## 3. What we are building (feature pillars)

1. **Daily current affairs, organised** — short notes per item, key facts, tagged by subject/topic, with a link back to the original source.
2. **Practice in the exam's own format** — MCQ practice, statement-wise MCQs, match the following, quizzes.
3. **Revision tools** — flashcards, a revision checklist, bookmarks.
4. **PYQ library and the link to news** — 10–15 years of real PYQs, each news item linked to related PYQs.
5. **Pattern intelligence** — the mined pattern of how the commission asks current affairs; used to generate questions and to show "probable question formats".
6. **Live daily refresh** — a backend that takes owner-provided sources, fetches content, drafts everything, and a human reviews before it appears.

## 4. Honest framing of "probable questions" (product and legal rule)

- We never claim a question *will* come. The student-facing wording is **"Practice question in the commission's style"** and **"Likely format"**, not "predicted question".
- Generated questions are always labelled **AI-generated practice**, are human-reviewed, and are **never shown as a real PYQ**. Real PYQs are shown only from the official papers.
- No student-facing importance/probability score is shown until it measurably beats the baselines (this is already a project decision, `docs/DECISIONS.md`). Until then the "weights" are used internally to prioritise and are shown to students only as plain tags (e.g. "Economy-relevant").
- The importance dimensions you named (economic, political, geographical) are **our own tags**; the commission publishes no such weights. They are useful for prioritising and for generating balanced sets, and must be described that way.

## 5. Content sources and rights (must be settled before launch)

> Update 2026-12-16: see `docs/SOURCES_RESEARCH.md` — every coaching-site terms page we could read forbids copying/re-posting without permission; only PIB and Publications Division explicitly allow reuse with attribution. The MVP backbone is therefore open government sources plus the owner's own-words editorial notes; restricted text is not uploaded or sent to AI.

- Sources are **owner-provided** (the owner supplies the editorials and the list of institute/newspaper sources). The repository already models this: a `Source` has a display policy — **link only**, **summary with link**, or **full text licensed** — and the original link is always shown to the student.
- Institute magazines and newspaper editorials are **copyrighted**. Default policy: we store the source text privately, show our **own short summary plus a link to the original**, and show full text only for sources the owner has a licence/permission for. This is already enforced by the API (the private text never reaches students unless the source is `FULL_TEXT_LICENSED`).
- **Open item for the owner:** written permission or a licence for each institute source, and whether automated fetching of each site is permitted by its terms. Where it is not, content enters through the owner uploading it (PDF/text/URL) rather than a crawler.

## 6. Where we are today (map of what was built)

Everything below is merged on the working branch (PR #1) and was verified by tests; items marked unverified were not run against the real world.

| Capability needed | Status | What exists today |
|---|---|---|
| Accounts, roles, admin-only areas | **[BUILT]** | JWT auth, role read from the DB per request |
| News feed and detail (bilingual) | **[BUILT]** | feed, detail, categories/subjects, bookmarks; student routes never expose private source text or answer keys |
| Original source link / source tracking | **[BUILT]** | `Source` model, Sources desk, "Read the original at …" link |
| PYQ library (Prelims + Mains) | **[BUILT]** | browse PYQs with papers, subjects, Mains marks/word limit; Mains is browse-only |
| News ↔ PYQ mapping | **[BUILT]** | manual mapping desk with strength; "Not related" label; each mapping/label becomes evaluation data |
| Basic practice | **[PARTIAL]** | PYQ attempts for Prelims MCQs; no sets/quizzes/streaks/progress |
| PYQ ingestion from official PDFs | **[BUILT, unverified on real PDFs]** | Python toolkit: text-layer extraction, OCR path, bilingual split, answer-key parsing; staged for review |
| Reviewed import pipeline | **[BUILT]** | imports staged; nothing live until an admin approves; duplicate flags; provenance is server-controlled |
| AI drafting (Gemini) | **[BUILT, unverified live]** | `article draft`, AI PYQ extraction; output always marked and reviewed; needs a real API key to test |
| Measuring news↔PYQ linking | **[BUILT]** | BM25 linking evaluation and a year-by-year backtest with baselines; Evaluation desk |
| Daily fetching of sources | **[NEW]** | none. Today content arrives via CSV/JSON import or manual entry |
| Pattern mining (format/structure of CA questions) | **[NEW]** | `structuredData` and `QuestionFormat` exist, but statements/options are not parsed into a pattern profile, and PYQs are not yet flagged "current affairs" |
| Question generation (MCQ, statement-wise, match) | **[NEW]** | none |
| Short notes / flash notes generation | **[NEW]** | `summary` and `importantFacts` exist per article; flash-note and flashcard entities do not |
| Flashcards, revision checklist | **[NEW]** | none |
| Quizzes (sets, scoring, review) | **[NEW]** | attempts are stored per question only |
| Probable-format view for students | **[NEW]** | none |
| Scheduling, monitoring, deployment | **[NEW]** | local dev only; no scheduler, hosting, backups or alerts |
| PWA/offline, payments, other commissions | deferred | out of MVP |

**Key conclusion:** the foundation (sources, provenance, review gate, PYQ data, measurement) is in place and is exactly what the USP needs. The student-facing study experience and the generation/automation layers are what remains.

## 7. MVP scope

The principle: **publish the smallest product that delivers the daily loop (read → practise → revise) with trustworthy content, then add pattern sophistication.** The pattern engine can start simple and rule-based; it does not need embeddings to launch.

### 7.1 In the MVP

| ID | Requirement | Acceptance (summary) |
|---|---|---|
| M1 | **Daily brief**: each day a list of reviewed items, each with a 3–5 line note, key facts, subject tags and source link | Student sees only reviewed items; every item shows the original source; works in Hindi and English |
| M2 | **Daily ingest** from owner-provided sources (upload or approved fetch) into the existing review queue | Items arrive as staged drafts with provenance; nothing is live unreviewed |
| M3 | **AI draft of note, key facts, tags** | Marked as AI-drafted; reviewer edits; placeholder text cannot be approved |
| M4 | **Practice MCQs per daily item**: single-correct and statement-wise ("which of the statements is/are correct") | Each generated question has an answer + short explanation, is AI-marked, reviewed, and shows a "practice question" label |
| M5 | **Quiz mode**: a daily set (e.g. 10 questions) with score and answer review | Score and per-question review; attempts stored |
| M6 | **Match the following** question type | Generated and rendered in one UI pattern; reviewed |
| M7 | **Flashcards** from key facts, with simple spaced revision (known / again) | Cards generated per item, reviewed, student can mark known/again |
| M8 | **Revision checklist** (topics/items to revisit, tick off) | Per-student checklist built from bookmarked/missed items |
| M9 | **PYQ library linked to news**: "Related PYQs" on each item | Already built; shows only verified, published PYQs |
| M10 | **Pattern profile v1 and "likely format" tag** | Internal pattern profile from the loaded PYQs (see §8); questions generated using the observed formats; students see the format label only |
| M11 | **Admin review workflow** for generated items (accept/edit/reject, bulk) | Reviewer throughput target in §10; audit trail of who approved |
| M12 | **Reliability basics**: scheduled daily run, failure alert, backups, hosting | A failed day is visible to the owner before students notice |

### 7.2 Explicitly not in the MVP

Embeddings/RAG ranking, any student-facing probability or "importance score", payments/subscriptions, social features, advanced analytics, offline/PWA, other commissions beyond UPPCS, Mains answer practice/evaluation (Mains stays browse/read and link).

## 8. Pattern intelligence (the USP) — how it works

**Goal:** answer, from real papers, "how does the commission ask current affairs?"

1. **Load PYQs** for the last 10–15 years (official PDFs → toolkit → review). Needs the official papers; the sandbox cannot reach the commission site, so the owner downloads them into `data/`.
2. **Flag current-affairs questions.** A PYQ is "current-affairs-type" if it is about an event/development of its year rather than static knowledge. Method: reviewers label this on the review screen (a new field), assisted by the existing news↔PYQ linking. **[NEW]**
3. **Parse structure.** For each flagged question, record: format (single-correct, multiple statements, match, assertion-reason, chronology), number of statements/options, whether "which of the above is/are correct" patterns, negative phrasing ("not correct"), and the answer pattern. **[NEW]** (the fields `format` and `structuredData` exist).
4. **Weights.** Per year: share of current-affairs questions by subject/topic and by our tags **economic / political / geographical** (plus other tags the data shows, e.g. environment, science & tech, social, international). Reviewers apply tags; we count them. **[NEW]**
5. **Pattern profile v1** = distribution of formats and tags per year, trend over years, and typical phrasing templates per format. This drives generation prompts and the "likely format" label.
6. **Check it honestly.** The existing backtest measures whether a news item's topic was asked in the next exam; it already reports years as "untestable" when data is too thin. We report what the data supports, including "no reliable signal".

**Quantity reality check [ASSUMPTION]:** UPPCS Prelims GS is 150 questions a year, so 10–15 years is roughly 1,500–2,250 questions, and the current-affairs portion is a fraction of that. Patterns from a few hundred labelled questions are descriptive, not statistical proof; the product must not oversell them.

## 9. Generation requirements

For each approved daily item the backend drafts (all AI-marked, all reviewed):

- note (3–5 lines, bilingual where the source allows), key facts, tags
- flash notes and flashcards (one fact per card)
- practice questions in the profile's formats: single-correct, statement-wise (typically 3–4 statements), match the following
- an explanation for every answer, citing the item

Rules (binding):
- The model may use **only** the supplied source text; if it cannot, it says so. Output is validated against the import schema and rejected, never silently repaired.
- A generated question's answer is checked by a second pass (different prompt) and by the reviewer before it is live. Questions whose answer cannot be derived from the source are rejected.
- Generated content is stored separately from real PYQs and carries its AI marker permanently.
- Duplicate/near-duplicate questions across days are detected and flagged.

## 10. Operating constraints and capacity [ASSUMPTIONS to confirm]

- Volume target at launch: **8–12 items/day**, about **4 questions + 4 flashcards per item**, so roughly 40 questions and 40 cards to review per day.
- Review time budget: about **2 minutes per generated question** and **1 minute per card** → roughly **2–3 reviewer-hours per day**. If the owner cannot staff this, the volume must come down. Review capacity, not model cost, sets the pace.
- Publish by a fixed time each day (target, e.g. 08:00 IST) with a documented fallback when a day fails (see SOP).

## 11. Non-functional requirements

- **Accuracy:** nothing unreviewed is live; corrections are possible and visible; a "report an error" button on every question (M-nice-to-have, strongly recommended).
- **Privacy/security:** private source text and answer keys never reach students (built and tested); AI keys only in the toolkit environment; admin-only operations behind role checks.
- **Bilingual:** Hindi and English are both first-class; machine translation is AI-marked and reviewed like anything else.
- **Performance/cost:** mobile-first, light pages; AI cost per day tracked and capped.
- **Auditability:** who approved what, when (reviewer fields already exist).

## 12. Success metrics

- Content: percentage of daily items published by the deadline; review rejection rate of generated questions (target to be set after two weeks of data); reported-error rate.
- Student: daily active users, 7-day return rate, quiz completion rate, average questions practised per session, flashcards reviewed.
- Pattern engine: share of generated questions in formats actually seen in recent PYQs; later, backtest results vs the baselines.
- Ops: days with a failed pipeline run; time from source publication to live.

## 13. Risks

| Risk | Mitigation |
|---|---|
| Copyright of institute/newspaper content | Summary + link by default, owner-supplied sources, licences recorded per source |
| Wrong AI-generated answers harm students | Two-pass check, mandatory human review, error-report button, AI label |
| Reviewer capacity is the bottleneck | Cap daily volume to what review can handle; bulk review tools; reject-fast UX |
| Hindi OCR/extraction quality on official PDFs unknown | Review gate and warnings exist; test on the real papers first |
| "Predictability" overclaimed | Wording rules in §4; no score until it beats baselines |
| Fetching sites blocked or against terms | Upload path as a first-class alternative to crawling |
| Scope creep before launch | Cut line in §7; everything else waits |

## 14. Delivery plan (ordered, no dates committed)

| Step | What | Depends on | Gate to move on |
|---|---|---|---|
| 0 | Merge PR #1; owner decisions in §15 | — | — |
| 1 | **Load real PYQs** (10–15 years) through the toolkit and review them; flag current-affairs questions | Official PDFs from the owner | PYQ library populated and verified |
| 2 | **Pattern profile v1** (flag + structure + tags + reports) | Step 1 | Owner reads the profile and agrees it is meaningful |
| 3 | **Daily ingest + AI drafts** for notes/key facts/tags; a daily brief page | Source list and permissions | A week of daily briefs published by hand-triggered runs |
| 4 | **Generation**: MCQs, statement-wise, match; reviewer bulk tools | Steps 2–3 | Reviewer rejection rate acceptable; spot audit passes |
| 5 | **Student experience**: quiz sets, flashcards, revision checklist, "likely format" label | Step 4 | Usable on a phone in both languages |
| 6 | **Automation and ops**: scheduler, alerts, backups, hosting, error-report | Steps 3–5 | A full week unattended except review |
| 7 | **Closed beta** with a small aspirant group, then public MVP | Step 6 | Metrics in §12 collected for the beta |

Steps 3 and 2 can run in parallel once step 1 data exists.

## 15. Decisions needed from the owner

1. Source list and, for each, the permitted use (link-only / summary+link / full text licensed) and whether automated fetching is allowed.
2. ~~Who reviews daily content~~ — **decided: the owner reviews and publishes daily** (deadline set by the owner).
3. ~~Languages~~ — **decided: English first, Hindi integrated after.**
4. Is the daily target volume in §10 right?
5. Are "economic / political / geographical" the right tag set, or should we add others after seeing the data (environment, science & tech, social, international)?
6. Hosting and budget for AI usage per day.
7. Beta audience (how many aspirants, how recruited).
8. Whether other commissions come right after UPPCS, and who supplies their PYQs.
