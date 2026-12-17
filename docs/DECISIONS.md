# Decisions

- **PostgreSQL + Prisma:** relational constraints and provenance matter before semantic search; Prisma keeps database access typed and parameterized.
- **RAG deferred:** retrieval quality depends on a verified, structured corpus. Adding a vector store now would add operational complexity without trustworthy data.
- **Separate language fields:** preserves originals and makes review auditable.
- **Verified-only public reads:** prevents draft or unverified content leaking to aspirants.
- **pnpm monorepo:** keeps web, API, and shared contracts independently deployable while remaining simple to run locally.
- **Python toolkit for extraction, AI and evaluation (Phase 1):** PDF, OCR and AI work is exploratory and library-heavy, so it lives in `tools/` and meets the API only through the versioned import format and the admin API. AI keys never enter the API, web app or repo.
- **Human review before anything is live (Phase 1):** imports are staged, approved item by item and created as `VERIFIED` + `DRAFT`. AI output is always marked and reviewed.
- **No student-facing score until it beats the baselines (Phase 1):** linking and predictability numbers are admin-only measurements. Nothing is shown to students until a method beats the BM25 and frequency baselines recorded in Phase 1 evaluation runs.
- **Provenance fields are server-authoritative:** approval writes the staged page number, extraction method and AI flags, ignoring edited payloads.
- **UNOFFICIAL answer-key kind:** no official key PDF is reachable for most real UPPSC papers, so third-party key tables are imported as `UNOFFICIAL` (shown to students with a visible label) instead of being mislabelled `PROVISIONAL`, and are replaced when an official key is obtained.
- **Model routing:** the owner's Model Routing Protocol is in the lowercase `claude.md`; keep that file name.

## Scoring, streaks and the progress dashboard (18 Dec 2026)

- **Two modes.** PYQ mode (the solve flow in the PYQ section) scores by the examination's own marking: the question's marks for a right answer, the penalty for a wrong one, nothing for a skip. Practice mode (the Practice page) gives 1 point for a right answer and 0 otherwise. Each attempt stores its mode and the points it earned.
- **UPPCS Prelims scheme.** 200 marks over 150 equal-mark questions (1.3333 each), and one-third of a question's marks deducted for a wrong answer (0.4444). Source: the instructions printed on the 2025 question booklet (Max. Marks 200; 150 questions; "one-third of the marks assigned to that question" for a wrong answer). The 2020, 2021 and 2024 papers are given the same scheme as an assumption, because their instruction pages were not in the files we hold; correct it per paper (`marksPerQuestion`, `negativeMarks`, `markingNote` on the paper) if a booklet says otherwise. New UPPCS Prelims papers created by the importer get the same default. A paper with no scheme falls back to practice scoring.
- **Skips and unjudged answers.** A skip is saved, scores nothing and does not extend the streak. An answer to a question with no published key cannot be judged, so it is saved as unmarked and scores nothing.
- **Streak.** A day counts when the student answered at least one question that day, in the student's own time zone (the app sends the UTC offset; India is +330). The streak is kept through today until the day ends. Flashcard and article activity does not count toward the streak yet.
- **Where the score is shown.** After every answer, in the session tally on the solve page, and on the profile dashboard (marks, points, solved, right, wrong, skipped, accuracy, by subject, by mode, a one-year activity grid and recent answers).

### GS Paper 2 marking (17 Dec 2026)
The first scoring release gave every UPPCS Prelims paper the GS Paper 1 scheme. Per the owner, the schemes differ by paper: **GS Paper 1** is 150 questions for 200 marks (+1.33 right, −0.44 wrong); **GS Paper 2** is 100 questions for 200 marks (+2 right, −0.67 wrong). The scheme is now chosen from the paper's code (`GS-I`/`GS-II`); a paper whose number is unknown gets no exam scheme and scores as practice points rather than a guess. Migration `20261218120000_gs2_marking` corrects existing GS-II papers and recalculates the points already saved on PYQ-mode attempts for them. Practice mode is unchanged (1 point for right, 0 otherwise), and the profile's "PYQ marks" counts PYQ-mode attempts only.
