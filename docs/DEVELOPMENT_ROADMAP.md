# Development roadmap

## Product direction (owner-confirmed)

The goal is to fetch day-to-day current affairs from sources the owner provides, and from them offer PYQ-based questions, MCQs, quizzes, flash notes, summaries and more.

Phase 1 (the Intelligence Engine foundation) is only the foundation: sources, provenance, a reviewed import pipeline, a Python extraction/AI/evaluation toolkit and stored evaluation results. **Daily fetching, MCQ/quiz generation and flash notes are NOT part of Phase 1.** Phase 1 has no crawling, no embeddings and no student-facing score.

Rules that apply to everything below: generated content must be marked as AI-generated, go through human review before it is live, and never be presented as a real PYQ.

## Suggested order

1. Load real data (official UPPSC PDFs, owner-provided editorials) through the Phase 1 import flow and read the baseline measurements (BM25 linking, backtest, frequency baseline).
2. Daily ingest pipeline for owner-provided sources, with provenance, source display policy and review.
3. Question generation (MCQs, quizzes), AI-marked and reviewed.
4. Flash notes and summaries, AI-marked and reviewed.
5. Embeddings/RAG and a predictability signal, compared against the Phase 1 baselines. No student-facing score until it beats them.

No dates are committed here.

## MVP plan

The MVP scope, feature IDs (M1–M12), delivery steps and owner decisions are in `docs/PRD_MVP.md`; the operating procedures are in `docs/SOP.md`. The order above is refined there (load PYQs → pattern profile → daily ingest and drafts → generation → student experience → automation → beta).

## Earlier milestones

1. Admin CRUD, role checks, news/PYQ ingestion, mappings, attempts and API tests (Milestone 2 foundation complete).
2. Phase 1 foundation (this branch): see `docs/ARCHITECTURE.md`.
3. Richer feed/detail/practice screens and progress state.
4. Flashcards, PWA/offline support, additional commissions.
