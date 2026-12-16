# Affairz

Affairz is a mobile-first current affairs and PYQ intelligence platform for State PCS aspirants. This repository contains the initial foundation for UPPCS: a Vite/React web app, an Express REST API, a Prisma/PostgreSQL data model, and shared validation/types.

## Prerequisites

- Node.js 20.12+ (22.x was used for validation)
- pnpm 11+
- Docker Desktop (for local PostgreSQL)

## Setup

```bash
pnpm install
copy .env.example .env
docker compose up -d postgres
pnpm db:generate
pnpm exec prisma migrate deploy
pnpm db:seed
pnpm dev
```

The web app runs at `http://localhost:5173`; the API health check is `http://localhost:4000/api/v1/health`.

To create or promote an administrator, set `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and optionally `ADMIN_NAME` in the root `.env`, then run `pnpm db:seed`. Admin creation is intentionally not exposed as a public registration endpoint.

Useful checks: `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm test:tools` (Python toolkit), and `pnpm build`. The toolkit is documented in [tools/README.md](tools/README.md).

## Environment

See [.env.example](.env.example). `DATABASE_URL`, `JWT_SECRET`, and `WEB_ORIGINS` are required. `WEB_ORIGINS` is a comma-separated allowlist; the development default supports both `localhost` and `127.0.0.1`. Never commit `.env` or production secrets.

## Scope and status

This foundation intentionally contains no fabricated news or historical questions. The public read APIs only return verified records. Admin ingestion, mappings, attempts, and full practice UI are the next implementation milestone. RAG, embeddings, payments, subscriptions, and multi-commission analytics are explicitly deferred.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/DATABASE_DESIGN.md](docs/DATABASE_DESIGN.md), and [docs/DEVELOPMENT_ROADMAP.md](docs/DEVELOPMENT_ROADMAP.md).
