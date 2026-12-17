# affairz-tools

Python toolkit for Affairz Phase 1: PDF extraction, AI drafting, import upload and evaluation. It talks to the API only through the versioned import format (`docs/import-format-v1.schema.json`) and the admin API. Nothing it produces is live: every upload lands in the admin review queue and a human approves it.

## Setup

    cd tools
    python3 -m venv .venv && . .venv/bin/activate
    pip install -e ".[dev]"      # use ".[dev,ai]" to add the Gemini provider
    python -m pytest -q          # or `pnpm test:tools` from the repo root

Python 3.12+ is required. Install the system packages (not pip): Poppler (`pdftotext`, `pdftoppm`, `pdfimages`; two-column text papers and scans need it) and, for scanned PDFs, Tesseract with English data (Hindi data is only used for whole-page fallback OCR).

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
        [--series A] [--answer-key KEY.pdf | --answer-key-csv KEY.csv --key-kind PROVISIONAL|FINAL|UNOFFICIAL] \
        [--extractor text|ai] [--english-column auto|left|right] [--no-ocr] [--max-pages 60] -o out.json
Extracts questions from an official PDF.
- `--extractor text` (default) reads the PDF text layer and falls back to OCR for pages with little or no text. `--no-ocr` disables that fallback (sparse pages then produce a warning or an error instead).
- Two-column bilingual pages (UPPSC prints Hindi and English side by side): the gutter is found per page from word positions (text PDFs) or from the ink profile of the 300 dpi render (scans), not from fixed coordinates, and only the English column is read, in reading order. `--english-column auto` (default) judges the side from the words (common English function words); `left` or `right` overrides it. A paper whose two columns are both English is read left then right. Single-column PDFs are read as before.
- Hindi in a legacy font (Kruti-Dev style: it extracts as Latin-looking garbage such as `dk;ZØe`) is never imported: the run prints `Hindi column not extracted (legacy font); English only` and leaves `questionHi` and Hindi option text out. Real Unicode Devanagari in the other column is kept (`questionHi`, `textHi`, merged by question and option number). English-only extraction is not penalised in the confidence score for the missing Hindi.
- Image pages (a full-page picture, even with an invisible OCR text layer from the scanner, which is unreliable) are re-read with the toolkit's own OCR: render at 300 dpi, erase long straight rules (hand-drawn answer boxes and the printed divider make Tesseract drop whole lines), crop the English column, `tesseract -l eng`, in parallel across pages. Booklet codes, page footers, watermark numbers, QR-code noise and low-confidence lines are dropped. Each question's confidence is the page's mean word confidence; OCR output always needs review. The scanned-Hindi warning is `Hindi column not extracted (scanned page); English only`.
- Hand-drawn circles, boxes or ticks on a scanned paper are never read as answers: answers come only from a key PDF with a text layer (`--answer-key`) or a key CSV (`--answer-key-csv`), never from the question PDF itself.
- Parsing handles options two per line (`(a) .. (b) ..`, also column-major `(a) .. (c) ..` / `(b) .. (d) ..`), markers glued to text, a fifth option (UPPSC sometimes prints `(e)`; 4 or 5 options are accepted, 2-6 are allowed by the import format), match-the-following tables with `Codes:` grids (table rows `A. ...` are question text, never options), statement lists with several items on one line, assertion-reason items (a wrapped line starting `(A) and (R)` is not option A), and letter-spaced words (`I n t e r n a t i o n a l`). A question whose number is missing in the print or lost to OCR is recovered from where option (a) restarts and flagged `question number not read; inferred from the order`.
- `--extractor ai` sends each page to the configured provider (`AI_PROVIDER=gemini`); `--max-pages` caps the number of pages (one model call each). Output is marked `extractionMethod = AI`.
- `--series` is the booklet series (A, B, ...) and also selects the series in a multi-series answer key.
- `--answer-key-csv KEY.csv` is the alternative for third-party key tables (mutually exclusive with `--answer-key`; needs `--key-kind`, normally `UNOFFICIAL`). The header row `question_number,answer,note` is required. A single letter A-D (any case) is the answer; an empty answer or anything else (`B/C`, `A/D`) leaves the item with no answer and prints a warning quoting the value and the note; a note on an answered row prints a warning carrying the note. A duplicate or non-numeric `question_number` is an error; numbers not in the paper and paper questions with no row are warnings; a key that answers under 80% of the questions is an error. `paper.answerKeySha256` is the SHA-256 of the CSV bytes. `--series` still sets `bookletSeries` (a CSV key has no series of its own).
- Key kinds: `FINAL` and `PROVISIONAL` for official keys, `UNOFFICIAL` for third-party tables, `NONE` for no key.
- `--answer-key` (or `--answer-key-csv`) needs `--key-kind`. A key is never invented or forced: an answer the key does not give is left empty, and no answer is attached to placeholder options.
- Warnings (questions with no options, merged text, unrecognised key lines) go to stderr only; the import format has no notes field.

Reading the commission's boxed answers (a deliberate, narrow exception to "never read marks"):

    affairz pyq read-key-boxes KEY_SCAN.pdf --out key.csv [--series D] [--english-column left|right|auto]
    affairz pyq map-key --key-questions key.csv.questions.json --key key.csv --import IMPORT.json --out mapped.csv

- Policy: the toolkit never reads hand marks as answers. `read-key-boxes` is the single exception, used only on a commission key-booklet scan you supply (the correct option of every question drawn inside a rectangle in both the English and the Hindi column). It is never called by `extract`. The output is a review CSV (`question_number,answer,note`, loadable with `--answer-key-csv`, kind `UNOFFICIAL` until a human has checked it) plus a sidecar `<out>.questions.json` (English stem and option text as OCR'd).
- Per question the English and Hindi boxes must agree. Agree: answer, empty note. One column readable: answer with a note. Disagreement, several boxed options or no box: the answer is left empty with a note; a letter is never guessed. Question numbers are read from the scan and a missing or repeated number is reported on stderr.
- Method: the page is levelled, OCR'd, every OCR'd word is painted out of the ink map and each option is tested for pen along a rectangle just outside its text (top and bottom edges allow a slight tilt). Expect gaps (questions whose option markers the OCR missed); always review the CSV, ideally against the page images.
- `map-key` carries a key between booklet sets of one paper that print the questions in a different order: questions are matched by text similarity (one-to-one) and the answer is carried by option text, not letter. Matches below a similarity threshold, or options that cannot be matched confidently, leave the answer empty with a note; every note carries the match score.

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
- Real UPPSC PDFs in the repository's tests: none (they are copyrighted and never committed); all fixtures are visibly synthetic. The layouts above were checked by running the CLI on real papers kept outside the repository.
- `affairz import` against a live API from the toolkit: the HTTP client is tested against a mock transport; the API side is tested separately.

## Known limitations

- Legacy-font Hindi is detected and skipped, not decoded (a Kruti-Dev to Unicode map would be a separate task).
- Scanned papers: OCR of photographed, tilted booklets is imperfect. Typical losses are a question number or an option marker misread, an option line dropped, and trailing Hindi question numbers leaking into the English crop. Expect most questions to be flagged; review every one against the page image. A column gutter must be visible in the ink profile; a page with text running across both columns is read whole.
- A scan whose embedded text layer is good is still re-OCRed (pages that are one big image are treated as scans). Use `--no-ocr` to keep the embedded layer.
- Letter-spaced text with a stray capital (`U nited`) and formulas or tables drawn as graphics are not repaired; an option with no text is warned about (`option text is empty`).
- A printed paper can itself be wrong (a duplicated option label such as two `(d)`, an omitted question number): the toolkit flags rather than corrects it.

- Hindi option labels, tabular multi-series answer keys, and subject names that differ in case or whitespace are not handled.
- Approval guards reject only all-blank options; a partly blank question is reviewer-visible but approvable.
- Article drafts: AI `suggestedTopics` are not validated; the placeholder constant is duplicated in Python and TypeScript with no sync test.
- The toolkit does not mirror the API's real-date check on `heldOn` or its http(s)-only URL rule; the API rejects bad values at upload.

### Checking a read key against the scan: `pyq key-review`

`affairz pyq key-review SCAN.pdf --key key.csv --key-questions key.csv.questions.json [--compare PW=other.csv] --out review.html`
builds one self-contained HTML file (page images embedded, nothing fetched) that shows each scan page next to the questions found on it,
with the reader's guess and any comparison keys as hints. Confident rows (both columns agreed) are pre-filled; every other answer counts
only after you tick it against the picture. It exports a key CSV (`question_number,answer,note`) that you can pass to
`affairz pyq extract --answer-key-csv`. Your ticks are kept in the browser's local storage. The output holds real scan images: keep it under `data/` (git-ignored).
