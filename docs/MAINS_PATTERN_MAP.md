# UPPCS Mains pattern map (2024 and 2025 papers)

Status: first pass, **two exam years only**. Tags are AI drafts and unreviewed. Treat every number below as a
working hypothesis, not a finding, until the owner has reviewed the tags and more years are added.

This document holds aggregates only. The question text lives in `data/derived/mains_pyq_2024_2025.{json,csv}`
(git-ignored, like all real exam text). Source papers were downloaded from the official UPPSC previous-papers page
and sit in `data/pyq/official-uppsc/` (also git-ignored).

## 1. How the data was made

- 14 official PCS Mains question papers (GS-I to GS-VI, Essay; 2024 and 2025) were OCR'd (English and Hindi, so
  English lines could be separated by script). General Hindi was skipped (language paper).
- 256 questions were captured: 238 General Studies, 18 essay topics.
- GS-IV 2025 was parsed poorly by OCR, so its pages were checked by eye. It holds 18 captured items, not 20. The
  case-study item is a paraphrased summary, and the real count of Section B items needs a manual check.
- Four items are truncated by OCR and flagged `textComplete=false` (GS-II 2024 one item, GS-IV 2024 one, GS-VI 2024 one,
  GS-IV 2025 the case study).
- Every row carries `tagMethod=AI-draft` and `reviewed=false`. Subject and current-affairs level are my judgement.
- The papers do not print the exam date. The 2024 paper cites the UP State Budget 2025-26, so it was set after that
  budget. Real dates are still needed before any time-window backtest.

## 2. Paper structure (identical in both years)

| Paper | Content | Items | Marks and limit |
|---|---|---|---|
| GS-I | History, culture, society, geography | 20 | A: 10 x 8 marks, 125 words. B: 10 x 12 marks, 200 words. Total 200 |
| GS-II | Polity, governance, international relations | 20 | same |
| GS-III | Economy, agriculture, science and tech, security, disaster | 20 | same |
| GS-IV | Ethics, integrity, aptitude, case studies | 20 | same |
| GS-V | Uttar Pradesh: history, culture, polity, governance | 20 | same |
| GS-VI | Uttar Pradesh: economy, agriculture, geography, science and tech | 20 | same |
| Essay | 3 sections of 3 topics; write 1 from each section | 9 topics | 50 marks, 700 words each |

All questions are bilingual and all are compulsory (except the essay choice).

## 3. How much of each paper is current affairs

Level 0 = static or conceptual. Level 1 = static topic with a recent policy or scheme angle. Level 2 = names a
2024-2026 event, policy, agreement or dataset.

| Paper | Year | Items | Level 2 | Level 1 | Level 0 | Level 1 + 2 |
|---|---|---|---|---|---|---|
| GS-I | 2024 | 20 | 0 | 2 | 18 | 10% |
| GS-I | 2025 | 20 | 0 | 3 | 17 | 15% |
| GS-II | 2024 | 20 | 3 | 5 | 12 | 40% |
| GS-II | 2025 | 20 | 3 | 7 | 10 | 50% |
| GS-III | 2024 | 20 | 2 | 6 | 12 | 40% |
| GS-III | 2025 | 20 | 2 | 7 | 11 | 45% |
| GS-IV | 2024 | 20 | 0 | 2 | 18 | 10% |
| GS-IV | 2025 | 18 | 1 | 4 | 13 | 28% |
| GS-V | 2024 | 20 | 0 | 7 | 13 | 35% |
| GS-V | 2025 | 20 | 3 | 4 | 13 | 35% |
| GS-VI | 2024 | 20 | 4 | 9 | 7 | 65% |
| GS-VI | 2025 | 20 | 6 | 13 | 1 | 95% |
| Essay | 2024 | 9 | 1 | 4 | 4 | 56% |
| Essay | 2025 | 9 | 0 | 6 | 3 | 67% |

Across all 256 items: 25 are level 2, 79 level 1, 152 level 0.

What this suggests (two years, small sample):

- **GS-VI (UP economy, agriculture, science and tech) is the most current paper.** In 2025 nearly every question
  hangs on a recent UP policy or scheme. It is the strongest argument for a UP government-policy feed.
- **GS-II and GS-III are roughly 40-50% current**: international agreements and summits, trade and FTAs,
  internal-security threats, AI and biotech, digital governance.
- **GS-I and GS-IV are mostly static.** Current affairs matters there only through examples and the digital
  governance and social-media angles in Ethics.
- **Essay topics are mostly evergreen themes** with a contemporary angle (AI, start-ups, women, agriculture,
  environment, foreign policy). They repeat across the two years.

## 4. Subject mix per paper

The mix is stable year on year, so subject weights can be learned.

- GS-I: society about 6-8 of 20 and geography about 5-7, with history 3-6 and world history 1-2.
- GS-II: polity 7-8, governance 6-7, international relations 5-6.
- GS-III: economy 6-10, internal security 5-6, agriculture 2-4, science and tech 2-3.
- GS-IV: ethics in governance 5-7, aptitude and attitude 7-8, thinkers 2-3, case studies 1-2.
- GS-V: UP history, polity, governance and culture dominate.
- GS-VI: economy, agriculture, science and tech, and geography or environment are about 5 each.

## 5. Themes that recur in both years

Internal security including organised crime and terrorism, social media and cyber threats, AI and technology,
employment, poverty and inequality, food and agriculture support (credit, insurance, irrigation), federalism and
Centre-State relations, judiciary and PIL, RTI and citizen charters, regionalism, smart cities and urbanisation,
globalisation, disaster management, UP investment summits. FTA and trade questions appear only in 2025, and green
energy only in 2025.

## 6. What this means for the product

1. A **UP government policy and scheme tracker** (budget, new policies, missions, summit outcomes) is worth more
   than any other single current-affairs feed for GS-V and GS-VI.
2. For GS-II and GS-III, track agreements, summits, trade, and security events from the 12 months before the exam.
3. Generate Mains practice as **descriptive prompts with word limits** (125 and 200 words, 8 and 12 marks), tagged by
   paper and section, never as MCQs.
4. Use the subject-mix numbers above as the starting weights, once the owner has reviewed the tags.

## 7. Limits and next steps

- Two years only. The pattern needs the older Mains papers (2018-2023) to be trusted.
- Tags are AI drafts. Review them in the admin queue before using the weights.
- Exam dates are missing, so the backtest window cannot be anchored yet.
- Prelims papers: official copies for 2020, 2021 and 2024 are not on the UPPSC page, and answer keys are not
  published there. The Prelims pattern map waits on the answer keys and dates.
