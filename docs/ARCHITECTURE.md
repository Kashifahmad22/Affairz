# Architecture

The monorepo separates `apps/web` (React/Vite presentation) and `apps/api` (Express REST boundary). Prisma is the only database access layer. `packages/shared-types` and `packages/validation` hold contracts that can be reused by both apps.

The API uses versioned routes under `/api/v1`, a consistent `{ success, data, meta }` response shape, Zod request validation, centralized errors, Helmet, CORS, and JWT bearer authentication. Public content is filtered to `VERIFIED`; write/admin modules will be added as a separate milestone.

The browser currently uses a small language dictionary and TanStack Query is installed for server-state features. No AI or vector infrastructure is present.

Milestone 2 adds protected admin routes for content entry and publication, published/verified-only student reads, mapping routes, and authenticated practice attempts. Answer evaluation is performed by the API against the stored verified answer; the browser never supplies a correctness value.
