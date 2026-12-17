# How the big institutes structure their current-affairs content

Status: first pass from three files the owner supplied (2026-12-16). This documents **structure and method only**. No passages are copied here or into the product. The files stay outside the repository (`data/` is git-ignored).

## 0. Files analysed, and a caution

| File | What it is | How I analysed it |
|---|---|---|
| Vision IAS, Monthly Current Affairs, September 2026 (108 pp) | Text PDF, 13 sections | Full text extraction: contents, headings, article lengths |
| NEXT IAS (MADE EASY), October 2026 magazine (about 92 pp) | Text PDF: cover story, features, "In-Shorts" | Text extraction: contents and heading frequencies |
| Drishti, "Ghatna Chakra" 2026 (176 pp, English) | **Scanned images, no text layer** | I looked at four sample pages (pp. 3–6) only; OCR is not installed here, so I did not read the rest |

**Caution:** the NEXT and Ghatna Chakra copies carry watermarks from third-party "free PDF" sites. Publishers' terms (see `docs/SOURCES_RESEARCH.md`) forbid redistribution, and such copies may not be what the publisher sells. For the project I recommend obtaining legitimate copies; keep all of them in `data/` and never commit or share them. Studying structure for our own design is fine; copying their wording is not.

## 1. Vision IAS, September 2026

**Organisation (13 sections, subject-wise):** Polity & Governance · International Relations · Economy · Security · Environment · Social Issues · Science & Technology · Culture · Ethics · Schemes in News · Places in News (World) · Places in News (India) · Personalities in News. The last three are largely visual (maps and pictures).

**Numbers (from text extraction, approximate):**
- 34 full articles, median about 730 words, range about 400–1,900.
- 93 "News in Shorts" items, median about 115 words, grouped at the end of each subject.
- Heavy bullet use (about 1,150 bullet lines in 100 pages); two- and three-level bullets.
- No MCQs, and no explicit "Prelims/Mains" tags in the text.

**Full-article template (repeated):**
1. Headline (the topic, not a sentence).
2. **Why in the News?** one to three lines: the trigger event.
3. **About / Background** of the scheme, law or institution: what, when, who.
4. **Key provisions / Objectives / More on the News:** facts as bullets.
5. **Significance**, then **Challenges / Issues**.
6. **Way Forward**, then **Conclusion** (a closing line; "Conclusion" appears in about 24 articles).
7. Boxes: related Supreme Court cases, "Related News", legal provisions, data tables.

**News-in-Shorts template (the highest-yield unit for Prelims):** trigger line (who did what) → 2–5 bullet "About X" with fixed labels such as Established / Composition / Key functions → sometimes a small side box (e.g. rights, legal basis).

**Other design signals:** every item has a stable numbered path (1.1, 1.5.3), so a student can navigate; the contents page doubles as a revision checklist.

## 2. NEXT IAS, October 2026

**Organisation:** **Cover Story** (about 12 items with analysis) → **Feature Articles** (about 12, thematic essays) → **In-Shorts** by subject: Polity & Governance, International Relations, Economy, Environment, Geography, Science & Technology, Social Issues, Culture & History, with a "Compilation of UPSC-relevant news from 1st to 23rd" date stamp.

**Article template (observed on the cover story):** one-line "recently…" trigger → **Summary of Events** (bullets) → **Relevant Concepts** (the static background, e.g. constitutional entries, leading cases) → **Significance / Challenges / Way Forward** headings.
**In-Shorts:** one line per item in the contents, a few lines each, subject-wise.
No MCQs in the body text I extracted.

## 3. Drishti, Ghatna Chakra 2026 (four sample pages)

A different species: **one-line question-and-answer fact capsules.** Each entry is a question with a date in brackets and a bold one-line answer ("Where was X held? (date)" → "Place"), often followed by two or three linked follow-up questions (who inaugurated, what cost, which scheme). Grouped under headings such as national and **International**. It reads like a revision list built for **fact recall**, which is how Prelims asks events (who, where, which, how many).
Caveat: I saw four pages, so I cannot tell you its full section list or how it is cross-referenced.

## 4. What the three have in common (the "methodology")

1. **Subject-wise grouping**, in the UPSC order, with the same core subjects.
2. **Two depths:** a few long analytical pieces, and many short fact items. Roughly 1 long to 3 short in Vision.
3. **Every item starts with the trigger** ("Why in the news"), then static background, then facts, then (for analysis pieces) significance, challenges and way forward.
4. **Facts as bullets with fixed labels** (Established, Composition, Objective, Key features) so they are scannable.
5. **A navigable contents list**, which students use to revise.
6. **Monthly cadence** plus a date range. Ghatna Chakra shows a date on every fact.
7. **None of the long-form products includes MCQs in the body.** That is the gap our product fills: our practice questions, flashcards and revision checklist sit on top of the same kind of content.

## 5. Mapping to Affairz (what we copy as a *method*, not text)

| Institute pattern | Affairz content type | Notes |
|---|---|---|
| Long analytical article | **Daily analysis note** | 250–400 words (shorter than Vision's median 730, for a daily mobile read); sections: Why in the news → Background → Key facts → Significance → Challenges → Way forward |
| News in Shorts | **Short note / fact card** | About 100–120 words, labelled bullets; becomes a flashcard source |
| Ghatna Chakra one-liners | **Fact capsules and flashcards** | One question, one answer, a date, a place/person; our generated cards follow this shape |
| Subject sections | Subject and topic tags | Already modelled (`Subject`, `Topic`) |
| Schemes / Places / Personalities in News | **Dedicated trackers** | Worth adding as filters: Scheme, Place, Person. Both Vision and NEXT use them, and Prelims asks them often |
| Contents page | **Revision checklist** | Planned feature M8 |
| (none: no MCQs) | **MCQs, statement-wise, match-the-following** | Our differentiator; shaped by the PYQ pattern profile, not by the magazines |
| (none) | **UP-specific section** | Needed for UPPCS and absent from UPSC magazines: UP schemes, UP government decisions, UP places and personalities |

## 6. The generation recipe (what Gemini receives)

Two methodology inputs, both stored in the repo as versioned text/JSON files and recorded on each generated item:

1. **Content-style spec** (from §1–§5): section order, word budgets, label vocabulary, tone, the trigger-first rule.
2. **PYQ pattern spec** (from the pattern miner; to be built): which question formats the commission uses for current affairs, statement counts, phrasing templates, negative phrasing, and the topic mix. Its absence today is the biggest dependency; it needs the real PYQs loaded and flagged first.

Source text given to the model is limited to what we are allowed to process (Tier A and the owner's own-words notes; see `docs/SOURCES_RESEARCH.md`). The three magazines' **text is never an input**: they teach the style, not the content.

Rules that carry over from Phase 1: output marked AI-generated, validated against the import schema, rejected rather than repaired, human-reviewed (the owner) before anything is live.

## 7. Two corrections to the plan as I understood it

- "Ghatna Chakra and other stuff" cannot be an ingest source: it is a Drishti paid product with the terms quoted in `docs/SOURCES_RESEARCH.md`. It is excellent as a **style model for our fact capsules**, not as content.
- "Newspaper editorial" is free to read but not free to reuse. The daily flow stays as agreed: you read it, we store your own-words note, the link and the facts.

## 8. What I need next

1. The "old weekly magazines" you mentioned (Drishti and others), to see whether weekly products use the same template as monthly ones.
2. Legitimate copies, or at least confirmation of how you obtained these, before we rely on them for anything more than internal study.
3. The real UPPSC PYQs (PDFs in `data/`) so the pattern miner can produce the second input in §6.
4. A Hindi sample when we reach the Hindi phase; Ghatna Chakra's Hindi edition is the natural comparison.

## 9. Six months of Vision IAS monthlies: is the template stable? (added 2026-12-17)

Files processed with plain text extraction (`pdftotext`, no page images, so the cost in tokens is low): December 2025, January, February, April, August and September 2026. Counts come from heading patterns and are approximate (about plus or minus 2 per month).

| Month | Sections | Full articles | Median words | News-in-Shorts items | Median words |
|---|---|---|---|---|---|
| Dec 2025 | 11 | 45 | 787 | 55 | 110 |
| Jan 2026 | 11 | 25 | 857 | 77 | 123 |
| Feb 2026 | 11 | 32 | 714 | 55 | 120 |
| Apr 2026 | 11 | 27 | 819 | 75 | 111 |
| Aug 2026 | 9 | 28 | 621 | 53 | 157 |
| Sep 2026 | 12 | 32 | 719 | 55 | 198 |

Findings:
- **The method is stable.** The same subject order (Polity, International Relations, Economy, Security, Environment, Social Issues, Science & Technology, Culture, Ethics, Schemes), the same trigger-first article template (a "Why in the News" line in almost every article), and long articles of about 620–860 words with shorts of about 110–200 words.
- **Mix per month:** about 25–45 analytical articles and 55–80 short items. Shorts are about two thirds of the items, and Economy and Environment carry the most shorts (Environment 24 in January, Economy 26 in April). So the **short, fact-dense unit is the main Prelims workhorse**, and it should be the main unit of our daily product too.
- **Fixed tail sections** (Schemes, Places, Personalities in News) are mostly images, so their content cannot be read from the text layer.
- **No MCQs or "Prelims pointer" markers in any of the six issues.** Confirmed gap.
- Within the sample the tags differ slightly between months (for example Ethics and Schemes appear in some months only), so our section list should be configurable, not hard-coded.

**Derived topic inventory.** I wrote the list of article and short titles per month (564 rows, with section) to `data/derived/institute_topics_2025-12_to_2026-09.csv` (git-ignored, internal). Purpose: later compare "what institutes chose to cover in a month" with "what the commission asked next", as one more signal for the pattern backtest. It holds titles only, not text.

**Still missing for continuity:** March, May, June, July, October and November issues, and the weekly products.
