# Architecture

The monorepo separates `apps/web` (React/Vite presentation) and `apps/api` (Express REST boundary). Prisma is the only database access layer. `packages/shared-types` and `packages/validation` hold contracts that can be reused by both apps.

The API uses versioned routes under `/api/v1`, a consistent `{ success, data, meta }` response shape, Zod request validation, centralized errors, Helmet, CORS, and JWT bearer authentication. Public content is filtered to `VERIFIED`; write/admin modules will be added as a separate milestone.

The browser currently uses a small language dictionary and TanStack Query is installed for server-state features. No AI or vector infrastructure is present.

Milestone 2 adds protected admin routes for content entry and publication, published/verified-only student reads, mapping routes, and authenticated practice attempts. Answer evaluation is performed by the API against the stored verified answer; the browser never supplies a correctness value.

## Public data projections

Every student-facing response that embeds a PYQ uses `publicPyqSelect` from `apps/api/src/lib/publicProjections.ts`. It never returns `correctOptionId`, `structuredData`, or workflow statuses. Practice lists use `practicePyqSelect`, which also withholds explanations until an attempt is submitted. Do not use `include: { pyqQuestion: true }` in a public route; Prisma `include` returns every scalar column, answer key included.

## Authentication

`requireAuth` verifies the JWT and then loads the user from the database, so the role used for authorization is the current one. A demoted or deleted account loses access immediately rather than when its token expires.
