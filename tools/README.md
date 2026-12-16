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
