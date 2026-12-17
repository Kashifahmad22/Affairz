# Database design

The schema is relational and UUID-based. `Examination` owns `PYQPaper`, which owns `PYQQuestion` and `QuestionOption`. `CurrentAffairSubject`/`CurrentAffairTopic` model content classification. `NewsPYQMapping` is the many-to-many bridge and also records the examination context and an optional relevance note.

Original Hindi and English fields are separate so translations never overwrite source text. `sourceDocument`, source URL, verification status, and timestamps support traceability and review. User bookmarks and attempts are scoped to users. The seed creates only the UPPCS examination record; no historical question data is invented.

## Phase 1 additions (migration `phase1_intelligence_foundation`)

- `Source` (name, kind, language, `displayPolicy`, active); `CurrentAffair` and `PYQPaper` reference it optionally.
- `CurrentAffair`: `sourceId`, `originalUrl`, `retrievedAt`, `sourceText`, `contentKind` (EDITORIAL/NEWS/EXPLAINER), `reviewedById`/`reviewedAt`, `aiDrafted`.
- `PYQPaper`: `stage` (PRELIMS/MAINS), `paperCode`, `heldOn`, `bookletSeries`, `fileName`, `fileSha256`, `officialUrl`, `answerKeyKind` (PROVISIONAL, FINAL, UNOFFICIAL or NONE), `answerKeyFileSha256`. Official PDFs are never stored, only name and SHA-256.
- `PYQQuestion`: question format `DESCRIPTIVE` for Mains, plus marks/word limit, page number, `extractionMethod` (MANUAL/PDF_TEXT/OCR/AI), `extractionConfidence`, reviewer fields.
- `ImportBatch` / `ImportItem`: staging area. Items hold the payload JSON, a status (PENDING/APPROVED/REJECTED), a duplicate pointer, review note, reviewer and the created record id (no foreign key by design).
- `EvalJudgment` (composite key article + question, label, judge, note), `EvalRun` (kind, method, params, gitSha, datasetSummary, metrics) and `EvalMiss` (detail JSON; no ordering column).
- Phase 1 added exactly one migration; the four earlier ones are unchanged.
