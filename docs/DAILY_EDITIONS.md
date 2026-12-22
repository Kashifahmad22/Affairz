# Daily newspaper editions (The Hindu and The Indian Express)

One import file per newspaper per day. Each file holds 10-20 high-yield articles (with notes, key facts,
subject tags and 2-4 practice questions each) plus a **daily brief** (snapshot, static/PYQ links, exam traps,
Mains practice, quick recall). Students pick a paper and then drill from month to day in the News section.

## Copyright rule (read first)

- The PDFs and their text **stay on the owner's machine**. Never upload them, never paste article sentences.
- Everything in an import file is our own wording: facts, figures, our analysis, with a source line
  ("Source: The Hindu, Delhi edition, 18 Dec 2026, p. 7") and a page reference.
- `sourceText`, full article text and quotations are never written to the file.
- Nothing is fetched from newspaper websites. Only PDFs the owner supplies are used.

## Daily steps

1. Save the day's PDFs locally (Delhi edition of each paper).
2. Give each PDF to the drafting model separately with the master prompt below (one run per paper).
   Papers are never mixed: an event covered by both gets its own article in each file, in that paper's framing.
3. Check the output file locally:
   - `cd apps/api && pnpm validate:import ../../data/derived/daily/<date>.<paper>.import.json` (same rules as the server)
   - `PYTHONPATH=tools tools/.venv/bin/python -I -m affairz_tools.daily_copycheck <import.json> <local-paper-text.txt> --n 8`
     must print `0 shared 8-word runs` (it compares against the local PDF text only).
4. In Admin -> Review queue -> **Import a document**, upload the file. It is staged as DRAFT with the brief.
5. Review each article (facts, answers, subjects), approve, then **Publish approved**. The daily brief for that
   paper and date publishes together with the batch. Re-importing the same paper and date replaces the draft brief.
6. Students see it at News -> choose the paper -> pick the month -> pick the day. The daily brief page is
   `/news/edition/<the-hindu|the-indian-express>/<YYYY-MM-DD>`.

Item dates must equal the edition date; the importer rejects mismatches. Subject names must exist in the
catalogue (History, Art & Culture, Indian Polity & Governance, Geography, Indian Economy,
Environment & Ecology, General Science, Uttar Pradesh Special, Current Affairs).

## What students can and cannot see

- Student routes never return correct answers, `aiDrafted`, import metadata or unpublished briefs.
- The brief returns only the Mains question text; the model structure and the fill-in-the-blank answers and
  match-pair key are returned only by `POST /news/editions/:id/reveal` when the student asks.
- Everything is `aiDrafted` and stays DRAFT until a human approves it.

## Master prompt (use once per paper)

```
ROLE
You are an UPPCS (UP PSC) mentor and current-affairs analyst preparing study material for Prelims (GS-I)
and Mains (GS I-VI, especially GS-V and GS-VI Uttar Pradesh). The attached file is ONE newspaper edition
({PAPER}, {EDITION}, {DATE}). Work only from facts in the file plus well-established static knowledge.

SELECTION
Keep 10-20 items with real exam value: polity and constitution, courts and law, economy and schemes,
reports and indices, environment, science and space, international relations, Uttar Pradesh, social issues.
Drop party politics, rallies, local crime, celebrity news, routine corporate results and sports trivia
(keep a sports item only if it is a national award or a major international event).
Every item must carry its page number.

PAPER-SPECIFIC HANDLING
{PAPER} = The Hindu
  - Editorials and Op-Ed: capture the argument in 3-4 neutral points (what is the issue, what the
    editorial recommends, one counter-view) and a Mains angle. Mark contentKind EDITORIAL.
  - News pages (1-9) and "Text and Context" or explainer boxes: capture dates, figures, bodies, case names.
  - Data and reports (IOM, NITI, RBI, ministry releases): name the publisher and the headline figures.
{PAPER} = The Indian Express
  - "Express View" editorials: argument, reasoning, recommendation (contentKind EDITORIAL).
  - "Explained": definitions, timelines, thresholds, causes and consequences (contentKind EXPLAINER);
    these are usually the richest Prelims material.
  - Opinion/idea pages: only when they carry an analytical angle usable in Mains.
  - Legal and policy pages: case names, sections, bench, ratio.

OUTPUT (strict JSON import document, formatVersion 1, kind ARTICLE, source.name = "{PAPER}")
Per article: headlineEn (our own headline, not the paper's), summaryEn (2 sentences), contentEn (our notes,
a "Source: {PAPER}, Delhi edition, {date}, p. N" line is added), importantFacts (3-6 exact facts),
contentKind, caType, suggestedSubjects (catalogue names only), likelyFormats, practiceQuestions (2-4),
aiDrafted true, publishedAt = {DATE}T00:00:00Z, originalUrl = the paper's home URL.
Edition brief ("edition"):
  - snapshot: the 5 most important items, one line each, tagged with the UPPCS paper
  - staticLinks: 3-4 items linked to static concepts (articles, acts, years, bodies); the pyqAngle must be
    phrased "Likely framing: ..." and must not claim a past-year frequency
  - examTraps: 1-3 exact factual traps (confusable schemes, numbers, bodies)
  - mains: one 8-mark/125-word question (UP-linked where possible) and one 12-mark/200-word analytical
    question, each with a 4-part model structure (introduction, corePoints, upContextAndData, conclusion)
  - recall: 5 fill-in-the-blanks (use ____) and a 4-pair match (left, right)

QUESTION RULES (UPPCS style)
Per day aim for: factual one-liners, multi-statement ("consider the following statements"),
assertion-reason (A/R), and match or chronology. Every question must be answerable from the paper's facts
or standard static knowledge, with a one-line explanation. No invented figures, no trick answers that
depend on an unverified fact, no mixed language. English only (no Indic script).

HARD RULES
- 100% accuracy. If a figure, name or date is unclear in the file, leave it out or mark it for review in
  your reply, never guess.
- Own wording only. Do not copy a sentence or distinctive phrase from the paper; paraphrase and restructure.
- No quotations, no full article text, no sourceText.
- Attribute disagreements between papers to each paper (do not merge their versions).
```

## How the pieces fit

- `DailyEdition` table: one row per (source, edition date): brief JSON, draft/published, linked to the import batch.
- Papers are two seeded `Source` rows (migration `20261219090000_daily_editions`); the paper filter matches the
  source name, "Monthly magazines" matches source kind.
- The brief is stored inside the same ARTICLE import document (`edition` object), so the existing Import screen
  and review flow are reused; no new import kind.
