---
name: daily-edition
description: Turn the day's uploaded newspaper PDFs (The Hindu, The Indian Express) into Affairz daily edition import files - own-wording notes, UPPCS practice questions and a daily brief - one file per paper. Use when the owner uploads a newspaper PDF or says "do today's Hindu / Indian Express".
---

# Daily edition (The Hindu / The Indian Express)

Read `docs/DAILY_EDITIONS.md` first: it holds the copyright rule, the import steps for the owner and the **master prompt** (the tuned UPPCS selection prompt, with Hindu and Indian Express handling). This skill is the operating procedure that gave the 18 Dec 2026 result (The Hindu 17 articles/42 questions, The Indian Express 16/40, each with a brief).

## Hard rules (never relax)
- Newspaper PDFs and text stay LOCAL. Output holds only our own wording plus "Source: <paper>, Delhi edition, <date>, p. N". No `sourceText`, no quotations, no copied sentences. No scraping of newspaper sites; only PDFs the owner supplies.
- No invented facts, answers or figures. If a number/name is unclear (esp. OCR), leave it out or list it for the owner to verify. Every question is `aiDrafted`; the owner reviews and publishes.
- English only in English fields (no Indic script). Two papers are processed SEPARATELY: an event in both papers gets its own article in each file, in that paper's framing; disagreements are attributed per paper.
- Never put secrets anywhere. No Gemini needed: you (Claude) write the content.

## Procedure
1. **Read the PDFs** (`Read` with `pages`, 4-6 pages per call for the large Hindu file; max 20).
   - The Hindu: usable text layer. The Indian Express: garbled text layer, so OCR: render pages to images (`pdftoppm -r 150`) and run `OMP_THREAD_LIMIT=1 tesseract <img> <out>` through `xargs -P4` (about a minute); read the OCR text, and view the page image when a number matters.
   - Make a page-by-page headline list first, then pick. Keep the OCR/text files outside the repo (scratchpad).
2. **Select 10-20 high-yield items per paper** (polity/courts/law, economy and schemes, reports and indices, environment, science, international relations, Uttar Pradesh, social issues). Drop party politics, rallies, local crime, celebrity, routine corporate results, sports trivia. Editorials/op-eds -> `contentKind EDITORIAL` with a Mains angle; Explained pieces -> `EXPLAINER`.
3. **Write the content with the templates** in this folder: copy `daily_common.py`, `part_template.py` and `build_template.py` into `data/derived/daily/` (git-ignored), write 2-4 questions per article (mix: single-correct, multi-statement, assertion-reason, match/chronology; plausible distractors; one unambiguous answer; one-line explanation), then the brief (5 snapshot lines, 3-4 static/PYQ links phrased "Likely framing: ...", 1-3 exam traps, 2 Mains questions with 4-part model structures (8 marks/125 words UP-linked; 12 marks/200 words analytical), 5 fill-in-the-blanks, 4 match pairs). `balance()` in `daily_common.py` shuffles single-correct options so the key is not skewed.
4. **Build**: `cd data/derived/daily && python3 -I build_<paper>.py` -> `<date>.<paper>.import.json`. Item dates must equal the edition date. Subject names must be from the catalogue (History, Art & Culture, Indian Polity & Governance, Geography, Indian Economy, Environment & Ecology, General Science, Uttar Pradesh Special, Current Affairs).
5. **Validate** (all must pass):
   - `cd apps/api && pnpm validate:import ../../data/derived/daily/<file>`
   - `PYTHONPATH=tools tools/.venv/bin/python -I -m affairz_tools.daily_copycheck <file> <local paper text .txt> --n 8` -> `0 shared 8-word runs` (reword flagged sentences).
   - Python check: `validate_document` + no Indic script in questions.
6. **Deliver**: `SendUserFile` both files with counts; list the facts the owner should verify (OCR numbers, static-knowledge claims, cross-paper discrepancies). Owner then: Admin -> Review queue -> Import a document -> approve -> Publish approved (the brief publishes with its batch).
7. Do not commit the PDFs or the import files (`data/` is git-ignored).

## Using a subagent
The owner may ask for a subagent per day: give it this skill's folder path, `docs/DAILY_EDITIONS.md`, the two PDF paths and the date; tell it not to commit; and verify its two files with step 5 yourself before sending.
