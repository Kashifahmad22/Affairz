# Affairz — Standard Operating Procedures (SOP)

Status: draft for owner review. Companion to `docs/PRD_MVP.md`.
Legend: **[RUNS TODAY]** can be done with what is built now; **[PLANNED]** depends on a feature the PRD lists as new — the procedure is written now so the product is built to fit it.

Principles that apply to every procedure:
1. **Nothing is live until a human approves it.** AI drafts, humans decide.
2. **Always show provenance.** Every item keeps its source and original link; AI output keeps its AI marker.
3. **Generated questions are never presented as real PYQs.**
4. **No secrets in chat, repo or logs.** AI keys and the admin token live only in the environment of the machine running the toolkit.
5. **When unsure, skip or reject.** A missing item is cheaper than a wrong one.

---

## 1. Roles

| Role | Responsibilities |
|---|---|
| Owner | Chooses sources and licences, final say on policy, receives the daily "published / failed" status |
| Content reviewer (1+) | Reviews and approves daily items and generated questions/cards; applies tags |
| PYQ reviewer (can be the same person) | Verifies extracted PYQs and flags current-affairs questions |
| Operator (can be the owner) | Runs the toolkit commands, watches the pipeline, handles failures |
| Developer | Fixes defects, ships changes through branch + review |

## 2. Environment and access [RUNS TODAY]

Toolkit environment variables (set on the operator's machine only):

| Variable | Meaning |
|---|---|
| `AFFAIRZ_API_URL` | API base (default `http://localhost:4000/api/v1`) |
| `AFFAIRZ_ADMIN_TOKEN` | admin JWT used by the toolkit |
| `AI_PROVIDER` | `none` (default) or `gemini` |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | only when `AI_PROVIDER=gemini` |

Setup: `python -m venv tools/.venv && tools/.venv/bin/pip install -e "tools[dev]"` (add `[ai]` for Gemini). Tesseract with Hindi data is needed only for scanned PDFs. Official PDFs go in `data/` (git-ignored; the database stores only file names and SHA-256 hashes).

## 3. SOP-1 — Onboard a source [RUNS TODAY]

Do this once per source, before any of its content is used. Assign a tier (see `docs/SOURCES_RESEARCH.md` §3): **A** open/reusable, **B** licensed, **C** restricted. For Tier C sources (The Hindu, institutes, newspapers without a licence) do **not** upload their text or send it to the AI: the owner writes an own-words note with the link and facts, and that note is what enters the system.

1. Owner records: name, kind, URL, and the **permitted use** — link only, summary with link, or full text licensed (evidence: licence/permission or terms reviewed).
2. Admin → **Sources** desk: create the source with that display policy. Do not set "full text licensed" without written permission.
3. Decide the intake method: **upload by the owner** (default) or **automated fetch** (only if the site's terms allow it) [PLANNED].
4. Record the decision and date in the source notes.

Done when the source exists with a display policy and an intake method.

## 4. SOP-2 — Load PYQs for one paper [RUNS TODAY]

Used for the 10–15 year backfill, then yearly for new papers.

1. Owner downloads the official paper PDF (and the official answer key) from the commission site into `data/`.
2. Extract: `affairz pyq extract data/<paper>.pdf --year YYYY --stage PRELIMS|MAINS --paper-code CODE --held-on YYYY-MM-DD [--answer-key data/<key>.pdf --series X] -o out.json`
   - Read every warning on screen (numbering gaps, "no options parsed", withdrawn answers, skipped pages). Warnings mean "a human must look".
   - Use `--no-ocr` if OCR is not installed and the PDF has a text layer; scanned PDFs need OCR.
   - `--extractor ai` (needs `AI_PROVIDER=gemini`) is allowed only as a fallback; its output is marked AI.
   - Answer key kinds: `FINAL` (official final key), `PROVISIONAL` (official provisional key), `UNOFFICIAL` (a third-party key table, used only when no official key PDF can be had), `NONE` (no key). Students see a visible label for UNOFFICIAL ("Unofficial answer key (not verified against UPPSC)") and PROVISIONAL ("Provisional key").
   - For a third-party key table, type it as a CSV (`question_number,answer,note`; only the bare answer letters, never the third party's explanations) and run with `--answer-key-csv key.csv --key-kind UNOFFICIAL`. A question the key does not settle (for example `B/C`) gets no answer and a warning; the reviewer decides or rejects it.
   - Alternative for hand-typed data: `affairz pyq from-csv questions.csv ...`.
3. Upload: `affairz import out.json`. Nothing is live yet.
4. Admin → **Review queue**: open the batch. For each item compare against the PDF, fix text/options/answer, then approve or reject. Duplicates are flagged; items with blank options or placeholder text cannot be approved.
5. Spot-check 10% of approved items against the PDF; if any error is found, check the whole paper.
6. Publish approved questions from the PYQ desk (an MCQ without an answer key cannot be published).
7. **[PLANNED]** Mark each question as current-affairs-type and apply tags (economic / political / geographical / others).

Done when: all questions of the paper are approved or rejected, none left pending, spot-check passed.
Never type or "fix" a question from memory — only from the official paper.

## 5. SOP-3 — Daily content cycle (the core procedure)

Target: published by the agreed time every day. Times below are a template [ASSUMPTION — set by the owner].

| Time | Step | Who | Status |
|---|---|---|---|
| T-6h | Collect: owner uploads the day's editorials/articles (or approved fetch runs) | Owner / system | upload **[RUNS TODAY]**, fetch **[PLANNED]** |
| T-5h | Draft | Operator | **[RUNS TODAY]** |
| T-4h → T-1h | Review and edit | Reviewer | **[RUNS TODAY]** for notes; generated questions/cards **[PLANNED]** |
| T-30m | Final check and publish | Reviewer / owner | **[RUNS TODAY]** |
| T | Daily brief live; owner gets status | System | status message **[PLANNED]** |

### 5.1 Collect
- Only items from onboarded sources (SOP-1). Keep the original URL and retrieval time.
- Skip an item if the permitted use is unclear. Do not copy long passages into student-visible fields.

### 5.2 Draft [RUNS TODAY]
- `affairz article draft FILE... --source "Source name" --url URL --published-at <ISO time> [--subject "Name"]` then `affairz import <draft>.json`.
- With `AI_PROVIDER=none` the tool writes placeholder drafts ("TODO: write summary"); these **cannot be approved** until a human writes the text.
- With Gemini, the model sees only the supplied source text, may suggest only the subjects you pass in, and its output is validated; rejected output means "write it by hand".

### 5.3 Review checklist for an article (reviewer)
- [ ] Facts match the original source (names, numbers, dates, places).
- [ ] Note is in our own words; no long copied passages.
- [ ] Hindi and English agree; machine-translated text is AI-marked and read once.
- [ ] Subject/topic tags are right; exam relevance is plausible.
- [ ] Source and original link are correct and shown.
- [ ] AI marker kept for AI-drafted text.
Approve (item becomes verified, publication still draft) → publish from the news desk.

### 5.4 Generate and review questions and cards [PLANNED]
Checklist per generated question:
- [ ] The answer is **derivable from the source item** — if not, reject.
- [ ] Exactly one defensible answer (for "which of the statements are correct" check every statement).
- [ ] Format matches a format the commission really uses (pattern profile).
- [ ] No ambiguity, no trick wording that depends on outside knowledge.
- [ ] Explanation is correct and cites the item.
- [ ] Not a near-duplicate of another recent question.
- [ ] Labelled AI-generated practice; **not** labelled as a PYQ.
Per flashcard: one fact, correct, short, bilingual consistent.
Reject by default when time is short; do not lower the bar to hit volume.

### 5.5 Publish and verify
1. Publish reviewed items.
2. Open the student site as a student (not admin): the brief loads; spot-check that no source text beyond policy, no answer keys on unanswered questions, and no draft items are visible.
3. Owner receives the day's summary: items published, items rejected, failures **[PLANNED automation; today: operator reports by message]**.

### 5.6 If a day fails
- Source missing or fetch blocked → publish a shorter brief from what is reviewed; never publish unreviewed items to fill space.
- Reviewer unavailable → publish only the items already approved; carry the rest to the next day marked as such.
- Pipeline down → post a short notice on the site, fix, backfill next day. Record it in the incident log (SOP-7).

## 6. SOP-4 — Pattern profile refresh [PLANNED]

Run after each new year of PYQs is loaded and then at a fixed cadence (e.g. monthly).
1. Confirm all loaded PYQs are reviewed and current-affairs flags/tags are applied (SOP-2 step 7).
2. Generate the pattern report: per year, format mix, statement counts, subject/topic shares, tag shares, negative-phrasing share, trend over years.
3. Run the existing evaluation: `affairz eval linking` and `affairz eval backtest --stage PRELIMS --year YYYY ... --method bm25|frequency`; read the runs in the Evaluation desk. Untestable years are expected when data is thin — do not treat them as zero.
4. Owner reviews the report. Record: what changed, whether the generation prompts/format weights are updated, and the date. Generation prompts change only through this step, and the version is stored with generated content.
5. No student-visible score or "probability" is introduced unless the backtest shows it beats the baselines (project decision).

## 7. SOP-5 — Corrections and error reports [PLANNED for the report button; the correction itself RUNS TODAY]

1. Error arrives (student report, reviewer notice, owner notice). Log it with the item id and time.
2. Reviewer checks against the source (or the official paper for a PYQ) within the agreed turnaround [ASSUMPTION: same day].
3. If wrong: edit or unpublish immediately (the admin desks support editing and unpublishing), then fix related items (the same fact may appear in cards and questions).
4. **Replacing an UNOFFICIAL key:** when an official key is obtained, re-extract the paper with `--answer-key official.pdf --key-kind FINAL` (or `PROVISIONAL`) and compare it with the published answers. Correct each differing answer on the existing question from the PYQ desk. Approving an item from the new import updates the paper's key kind to the official kind (re-imported questions are flagged as duplicates, so approve only the one item needed to carry the new kind, or ask the developer to set it). Do not leave a paper marked UNOFFICIAL once an official key is in; the student label disappears with the kind.
5. If a pattern of errors appears from one source or one prompt version, pause that generation path until fixed (SOP-6 step 3).

## 8. SOP-6 — Quality audit

- **Weekly:** pick 10 random published generated questions and 10 notes; the owner or a second reviewer re-checks them. Record the error count. If more than the agreed tolerance [ASSUMPTION: 1 in 20] is wrong, tighten review (e.g. mandatory second reviewer) for a week.
- **Per release:** run the full checks listed in `DAY_2_HANDOFF.md` (typecheck, lint, build, tests, e2e, toolkit tests, migration status) before deploying.
- **Monthly:** review rejection rate, reported-error rate, source mix, and AI cost.

## 9. SOP-7 — Incidents and changes

- **Incident** = wrong content live, private text/answer key visible, site down, or a secret exposed. Steps: contain (unpublish / take down), notify the owner, fix, record cause and prevention. If a secret was exposed, rotate it immediately.
- **Changes to code or schema** go through a branch and a pull request, with tests; migrations are append-only; no direct edits on the live database.
- **Access:** admin accounts are named and few; remove access when someone leaves.

## 10. Cadence summary

| Cadence | Activity |
|---|---|
| Daily | SOP-3 cycle; owner reads the status |
| Weekly | SOP-6 audit; source list review |
| Monthly | Pattern profile refresh (SOP-4); metrics review |
| Yearly | New official PYQ papers loaded (SOP-2) |
| Per new source | SOP-1 |
| On error | SOP-5 / SOP-7 |

## 11. What cannot be verified yet (be explicit with the team)

- Extraction quality on the **real** UPPSC PDFs (Hindi text, scanned pages) — test the first papers closely.
- Live Gemini behaviour and cost.
- The toolkit's `import` against a running server in production-like conditions.
- Reviewer throughput numbers in the PRD are assumptions until a week of real use.
