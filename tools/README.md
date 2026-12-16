# affairz-tools

Python toolkit for Affairz Phase 1: PDF extraction, AI drafting, import upload and evaluation. It talks to the API only through the versioned import format (`docs/import-format-v1.schema.json`) and the admin API. Nothing it produces is live: every upload lands in the admin review queue and a human approves it.

## Setup

    cd tools
    python3 -m venv .venv && . .venv/bin/activate
    pip install -e ".[dev]"      # use ".[dev,ai]" to add the Gemini provider
    python -m pytest -q          # or `pnpm test:tools` from the repo root

Python 3.12+ is required. For scanned PDFs install system OCR packages (not pip): Tesseract with Hindi and English data, and Poppler.

    Debian/Ubuntu: apt-get install tesseract-ocr tesseract-ocr-hin tesseract-ocr-eng poppler-utils
    macOS:         brew install tesseract tesseract-lang poppler

## Environment

| Variable | Default | Notes |
| --- | --- | --- |
| `AI_PROVIDER` | `none` | `none` or `gemini` |
| `GEMINI_API_KEY` | unset | required when `AI_PROVIDER=gemini` |
| `GEMINI_MODEL` | `gemini-2.5-flash` | the only place a model name is configured |
| `AFFAIRZ_API_URL` | `http://localhost:4000/api/v1` | |
| `AFFAIRZ_ADMIN_TOKEN` | unset | an admin JWT, obtained by logging in to the API |

Keys and the token are read only from the environment, never from files in the repo, and are never printed.

## Commands

Every command writes a JSON import document or talks to the admin API. Errors print a short message and exit non-zero (no raw tracebacks).

    affairz import FILE.json
Validates the document against the import format, then uploads it to the review queue (`POST /admin/imports`). Needs `AFFAIRZ_ADMIN_TOKEN`.

    affairz pyq from-csv questions.csv --year 2024 --stage PRELIMS --paper-code GS1 --held-on 2024-01-01 -o out.json
Builds an import document from a CSV (PYQs only). Columns: `question_number,page_number,format,question_en,question_hi,option_a_en,option_a_hi,...,option_d_hi,answer,marks,word_limit`.

    affairz pyq extract PDF --year 2024 --stage PRELIMS --paper-code GS1 --held-on 2024-01-01 \
        [--series A] [--answer-key KEY.pdf --key-kind PROVISIONAL|FINAL] \
        [--extractor text|ai] [--no-ocr] [--max-pages 60] -o out.json
Extracts questions from an official PDF.
- `--extractor text` (default) reads the PDF text layer and falls back to OCR for pages with little or no text. `--no-ocr` disables that fallback (sparse pages then produce a warning or an error instead).
- `--extractor ai` sends each page to the configured provider (`AI_PROVIDER=gemini`); `--max-pages` caps the number of pages (one model call each). Output is marked `extractionMethod = AI`.
- `--series` is the booklet series (A, B, ...) and also selects the series in a multi-series answer key.
- `--answer-key` needs `--key-kind`. A key is never invented or forced: an answer the key does not give is left empty, and no answer is attached to placeholder options.
- Warnings (questions with no options, merged text, unrecognised key lines) go to stderr only; the import format has no notes field.

    affairz article draft FILE... --source "Source name" --url URL (once per file) --published-at 2026-01-05T06:00:00Z \
        [--kind EDITORIAL|NEWS|EXPLAINER] [--subject NAME ...] -o out.json
Drafts article import items from `.txt`/`.html` files. With `AI_PROVIDER=gemini` the summary and body are AI-written and marked `aiDrafted = true`; with `none` it writes placeholder text (`TODO: write summary`) that must be edited by hand. The source name must match a Source registered in the admin.

    affairz eval linking [--dry-run]
    affairz eval backtest --stage PRELIMS --year 2024 --year 2023 --method bm25|frequency [--dry-run]
`--dry-run` computes and prints the run without posting it.

## Approval guards

The API refuses to approve (400) and the reviewer must edit or reject:
- a question whose options all have blank text (placeholder options from extraction);
- an article containing the placeholder text `TODO: write summary` in its headline, summary or body;
- a question with Hindi but no English text ("English text is required");
- a second approval of the same item (409).
Provenance (page number, extraction method and confidence, `aiDrafted`) is server-authoritative: approval writes the values staged by the tool, ignoring edits to them.

## Worked flow

1. Register the source (for example the UPPSC official source) in the admin Sources desk. Official PDFs go under `data/`, which is git-ignored; the database stores file names and SHA-256 hashes only.
2. `affairz pyq extract data/<paper>.pdf ... -o out.json`; read the stderr warnings.
3. `affairz import out.json`, then open the admin Review queue, correct each item and approve or reject. Approved records are `VERIFIED` + publication `DRAFT`; publish separately.
4. Do the same for editorials with `affairz article draft` (or by hand), then judge article/question pairs in the admin Mapping/Evaluation desks.
5. `affairz eval linking`, then `affairz eval backtest ...`; read the runs in the admin Evaluation desk.

## Evaluation

`eval linking` refuses to run (exit 1, nothing posted) until some article/question pairs are judged; with `--dry-run` and no judgments it also exits 1. `eval backtest` posts one run even if every year is untestable; each row then carries a `reason`. At most 2000 misses are posted (the worst-ranked, which can mix years); `datasetSummary.missesTotal` / `missesTruncated` record the full count and the admin Evaluation desk shows "Showing N of M misses".

Backtest definitions: the window is 365 days strictly before the earliest exam day of that stage and year; a year needs at least 20 candidate editorials to be testable; cut-offs are k = 5 and 10; BM25 uses `k1 = 1.5`, `b = 0.75`. The bm25 score (sum of the top 5 term-match scores) is length-biased towards longer articles; ties are broken by newest `publishedAt`, then id. `coverage@10` counts only questions linked to at least one in-window article; questions linked only to out-of-window articles are reported as `relatedOutsideWindow`. For `frequency`, `candidatesWithSubject` shows how many candidates could score at all, and a `note` appears when under half can.

## Not verified

- Live Gemini calls (tests use fakes; no key was available).
- Real OCR: Tesseract and Poppler are not installed in the development sandbox, so only the unavailable-OCR path is tested.
- Real UPPSC PDF layouts: parsing is tested on visibly synthetic PDFs only.
- `affairz import` against a live API from the toolkit: the HTTP client is tested against a mock transport; the API side is tested separately.

## Known limitations

- Hindi option labels, tabular multi-series answer keys, and subject names that differ in case or whitespace are not handled.
- Approval guards reject only all-blank options; a partly blank question is reviewer-visible but approvable.
- Article drafts: AI `suggestedTopics` are not validated; the placeholder constant is duplicated in Python and TypeScript with no sync test.
- The toolkit does not mirror the API's real-date check on `heldOn` or its http(s)-only URL rule; the API rejects bad values at upload.
