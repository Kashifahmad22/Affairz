# affairz-tools

Python toolkit for Affairz: PDF extraction, AI drafting and evaluation. It talks to the API only through the versioned import format (`docs/import-format-v1.schema.json`) and the admin API.

## Setup

    cd tools
    python3 -m venv .venv && . .venv/bin/activate
    pip install -e ".[dev]"      # add ",ai" for the Gemini provider
    python -m pytest -q

## Environment

| Variable | Default |
| --- | --- |
| `AI_PROVIDER` | `none` (or `gemini`) |
| `GEMINI_API_KEY` | unset |
| `GEMINI_MODEL` | `gemini-2.5-flash` |
| `AFFAIRZ_API_URL` | `http://localhost:4000/api/v1` |
| `AFFAIRZ_ADMIN_TOKEN` | unset (admin JWT) |

Keys are read only from the environment, never from files in the repo.

## Commands

    affairz import FILE.json
    affairz pyq from-csv questions.csv --year 2024 --stage PRELIMS --paper-code GS1 --held-on 2024-01-01 -o out.json

Uploaded items land in the admin review queue; nothing is live until approved. CSV import is for PYQs only. Columns: `question_number,page_number,format,question_en,question_hi,option_a_en,option_a_hi,...,option_d_hi,answer,marks,word_limit`.

## Evaluation

    affairz eval linking [--dry-run]
    affairz eval backtest --stage PRELIMS --year 2024 --year 2023 --method bm25|frequency [--dry-run]

`eval linking` refuses to run (exit 1, nothing posted) until some article/question pairs are judged. `eval backtest` posts one run even if every year is untestable; each row then carries a `reason`. At most 2000 misses are posted (the worst-ranked); `datasetSummary.missesTotal` / `missesTruncated` record the full count.

Backtest definitions: the window is 365 days strictly before the earliest exam day of that stage and year; the bm25 score (sum of the top 5 term-match scores) is length-biased towards longer articles; ties are broken by newest `publishedAt`, then id. `coverage@10` counts only questions linked to at least one in-window article; questions linked only to out-of-window articles are reported as `relatedOutsideWindow`. For `frequency`, `candidatesWithSubject` shows how many candidates could score at all, and a `note` appears when under half can.
