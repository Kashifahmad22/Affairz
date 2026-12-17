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
