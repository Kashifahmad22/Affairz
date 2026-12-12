# Decisions

- **PostgreSQL + Prisma:** relational constraints and provenance matter before semantic search; Prisma keeps database access typed and parameterized.
- **RAG deferred:** retrieval quality depends on a verified, structured corpus. Adding a vector store now would add operational complexity without trustworthy data.
- **Separate language fields:** preserves originals and makes review auditable.
- **Verified-only public reads:** prevents draft or unverified content leaking to aspirants.
- **pnpm monorepo:** keeps web, API, and shared contracts independently deployable while remaining simple to run locally.
