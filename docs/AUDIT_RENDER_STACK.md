# Isolated Render audit stack: review, deployment, rollback

Status: **prepared, not deployed.** Nothing below has run on Render yet. Production (`affairz-api`, `affairz-web`, `affairz-db`) is never touched.

## 1. What `render.audit.yaml` creates

| Resource | Name | Notes |
|---|---|---|
| PostgreSQL | `affairz-audit-db` (database `affairz_audit`, user `affairz_audit`, plan `basic-256mb`) | separate instance from `affairz-db`; `ipAllowList: []` so only services in the same Render account and region can connect |
| Web service (Node) | `affairz-audit-api` (plan `starter`) | build: install, `prisma generate`, API build; pre-deploy: `prisma migrate deploy`; start `node apps/api/dist/server.js`; health `/api/v1/health` |
| Static site | `affairz-audit-web` | builds `apps/web`, SPA rewrite `/* -> /index.html` |

Both services deploy branch `claude/admiring-wozniak-19rjx7` with `autoDeploy: false`.

## 2. Isolation checks (done by reading the file)

- Every name differs from production (`affairz-db`, `affairz-api`, `affairz-web`).
- `DATABASE_URL` comes only from `fromDatabase: affairz-audit-db`; there is no hard-coded URL, no env-var group and no `sync` from another service, so no production value is inherited.
- `JWT_SECRET` uses `generateValue: true`: Render creates a fresh random secret for this service. I never see it and it cannot equal the production one. (The API refuses to start in production if it is shorter than 32 characters or looks like a placeholder; Render's value is longer.)
- `WEB_ORIGINS` and `VITE_API_URL` are `sync: false`: Render asks for them at creation, nothing is copied from production. The API refuses non-https or localhost origins in production.
- The audit seed scripts additionally refuse any remote database unless `AUDIT_CONFIRM_REMOTE=<db host>` is set.
- No AI keys, `ADMIN_*` variables or production data are configured on this stack. AI drafting is off.

## 3. Manual settings Render requires

1. Render account connected to GitHub with access to `Kashifahmad22/Affairz`.
2. Dashboard, New, Blueprint, repository `Kashifahmad22/Affairz`, branch `claude/admiring-wozniak-19rjx7`, blueprint path `render.audit.yaml`, name it `affairz-audit`.
3. When prompted for the two `sync: false` values, enter:
   - `WEB_ORIGINS` = `https://affairz-audit-web.onrender.com`
   - `VITE_API_URL` = `https://affairz-audit-api.onrender.com/api/v1`
   These assume Render gives the services exactly those names in the URL. If a name is taken Render appends a suffix; then read the real URLs on each service page and correct both values (the web value is baked in at build, so the web service must be redeployed after any change).
4. Same region for all three resources (the default does this). Paid plans apply: a database and a starter web service.
5. Service Shell (needed for seeding) is available on paid web services such as `starter`.

## 4. Deployment procedure

1. Create the Blueprint as above and wait until the database is Available and both services are Live (pre-deploy runs the migrations).
2. Verify the connection **before any seeding**:
   - `https://affairz-audit-api.onrender.com/api/v1/health` returns success.
   - In the API service logs the migration step lists the migrations as applied.
   - Browser/curl CORS check: `curl -si -H "Origin: https://affairz-audit-web.onrender.com" https://affairz-audit-api.onrender.com/api/v1/health` shows `access-control-allow-origin` equal to that origin, and a different Origin gets no such header.
   - The website loads and its network calls go to the audit API, not to production.
   - `/api/v1/admin/imports` without a token returns 401.
3. Only then seed, from the **audit API service Shell** (not from any other machine):
   ```bash
   export AUDIT_CONFIRM_REMOTE="$(node -e "console.log(new URL(process.env.DATABASE_URL.replace(/^postgres(ql)?:/,'http:')).hostname)")"
   pnpm audit:accounts
   pnpm audit:seed
   pnpm audit:seed:editions
   ```
   `audit:accounts` writes two random passwords to `audit-credentials.local.md` in the shell's working directory (the file is not committed and disappears when the container is replaced). Read it once in the Shell and move the two passwords to the auditor through a private channel; do not paste them into chat or an issue.
4. Hosted test runs use `AUDIT_WEB` and `AUDIT_API` pointing at the audit URLs and the two audit accounts (see `AUDIT_HANDOFF.md` section 16).

## 5. Rollback and clean-up

- Bad deploy: on the affected audit service use Rollback to the previous deploy. Migrations that ran are not undone.
- Reset the audit data without deleting the stack: `pnpm audit:reset` in the audit API Shell (guarded to the audit database).
- End of audit: delete the Blueprint's three resources (`affairz-audit-web`, `affairz-audit-api`, `affairz-audit-db`) in the dashboard, which also deletes all synthetic data and the generated `JWT_SECRET`. Remove the two audit accounts' passwords wherever they were stored.
- Production is unaffected by any of these steps because it shares no resource with this stack.
