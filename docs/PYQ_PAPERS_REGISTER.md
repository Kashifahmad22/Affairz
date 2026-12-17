# Prelims PYQ register: exam dates and answer keys

Status as of 2026-12-17. No question text here. Real papers and key tables live in `data/` (git-ignored).

## 1. Exam dates (`heldOn` for the import)

The paper covers print only the exam-cycle year ("Prelims-2024"), not the sitting date.

| Paper | Held on | Evidence | Confidence |
|---|---|---|---|
| 2020 GS-1 | 2020-10-11 | News reports (Patrika and an exam-calendar page). No commission notice read. | Medium: needs a second source |
| 2021 GS-1 | 2021-10-24 | Several news reports (Scroll, Zee, DNA, Careers360). | High |
| 2024 GS-1 | 2024-12-22 | Many reports. Postponed from 27 Oct, then moved to 22 Dec in two shifts (GS-1 morning). | High |
| 2025 GS-1 | 2025-10-12 | Several reports (Scroll, Amar Ujala, Adda247). Provisional key reported 2025-10-18. | High |
| 2026 GS-1 | 2026-12-06 | Official UPPSC notice dated 2026-12-12 (read directly). The notice names booklet barcode 3275233, the same barcode printed on the 2026 booklet scan. | Confirmed |

## 2. Answer keys: what exists and what is usable

The UPPSC "View Answer Key" page needs a candidate login and redirects to the home page. Older key notices are no longer
on the commission's site. So no official key PDF is reachable for any year. What exists is third-party material.

| Paper | Source found | What it is | Status |
|---|---|---|---|
| 2020 | None on reachable hosts | | **Missing** |
| 2021 | None on reachable hosts | | **Missing** |
| 2024 | PW key table, "Set D" | Third-party transcription of the provisional key; Q19 shows B/C and Q95 shows A/D (two options accepted or the question dropped) | Parsed, 150 of 150. Spot-checked: 2 of 3 last questions fully confirmed from the question facts, the third (Q150, assertion-reason) arguable |
| 2025 | Drishti solutions document | Drishti's own solutions in question order; matches the booklet order (Q4 coalfield match confirmed) | Parsed, 150 of 150. Self-consistent on 148; Q31 disagrees with its own explanation, Q98 and Q134 have no explanation to check |
| 2026 | The owner's "Answer Key" PDF | Drishti's annotated copy of the commission's booklet scan, answers boxed. Spot-checked: Q11 to Q14 boxed answers are correct. | Not machine-readable; the importer refuses hand marks |

Which booklet set matters: question order differs between sets A to D. The 2024 table is Set D; the 2025 solutions follow the
CIZU-1-23 booklet; the 2026 scan is booklet HBAL-1-23.

## 3. Blocking decision for the owner

The import format only has key kinds PROVISIONAL, FINAL and NONE, and the toolkit only reads answers from an official key PDF.
None of the keys above is an official PDF, so importing them as PROVISIONAL would mislabel them. Options:

1. Add an UNOFFICIAL key kind (one small migration plus API and UI label), import these keys, and replace them when an
   official key is obtained.
2. Import the questions with no answers (key kind NONE) and attach keys only when an official PDF is available.

The files are in `data/derived/keys/` (2024 and 2025). Third-party sources forbid copying their explanations; only the
bare answer letters were taken, and none of their text is stored or shown.
