# Deploying Affairz (launch scope: PYQ library + practice)

Target: Render (API + static website + managed PostgreSQL), described by `render.yaml`. The blueprint has **not** been run on Render yet; the steps below include checks so a mistake shows up before students see it.

## What goes live

Published PYQs (real Prelims papers you approved), the PYQ library, practice with answer labels, accounts and bookmarks, and the protected admin desk. Not at launch: AI drafting, daily ingest, generated questions, flashcards, quizzes (see `docs/PRD_MVP.md` §14).

## Before you start

- A Render account connected to the GitHub repository, branch `claude/admiring-wozniak-19rjx7` (or merge to your default branch first and use that).
- Running cost on Render's paid plans (database + API); the website is a free static site. Check current prices on Render.
- Never put real PDFs, `.env` or API keys in the repository. Secrets are set only in the Render dashboard.

## Steps

1. **Create the blueprint.** Render dashboard, New, Blueprint, pick the repository. It creates `affairz-db`, `affairz-api` and `affairz-web`. `DATABASE_URL` and `JWT_SECRET` are filled in for you.
2. **Point the two services at each other.** After the first create you have two addresses. Set on **affairz-api**: `WEB_ORIGINS` = the website address (https, no trailing slash). Set on **affairz-web**: `VITE_API_URL` = the API address plus `/api/v1`. Redeploy both. (The API refuses to start in production with localhost or non-https origins, or a short/placeholder secret, so a wrong value fails loudly.)
3. **Create the admin and the subject catalog (once).** On `affairz-api` add `ADMIN_EMAIL`, `ADMIN_PASSWORD` (long, unique) and optionally `ADMIN_NAME`. Open the service Shell and run `pnpm db:seed`. Then delete `ADMIN_PASSWORD` from the environment variables. The seed is safe to re-run.
4. **Load the PYQs.** Sign in at the website as the admin, open Admin, Review queue, and upload each import JSON with "Import a document" (I will send you the files). Then per batch: pick the subject, or use "Approve confident suggestions", review what stays pending, then "Publish approved". Only approved questions that have an answer go live.
5. **Smoke test** (below).

## Smoke test after each deploy

- `https://<api>/api/v1/health` returns `{"success":true,...}`.
- The website loads, the PYQ list shows published questions, a practice attempt reveals the answer and marks the key kind (provisional / unofficial).
- Signed out, `https://<api>/api/v1/admin/imports` returns 401, and the PYQ responses contain no `correctOptionId` or `sourceText`.
- Signing in as a normal student does not show the Admin menu.

## Backups and recovery

Check in the Render dashboard that the database plan includes backups and how far back they go; run one test restore into a scratch database before relying on them. Keep the import JSON files and the toolkit outputs (git-ignored `data/`) somewhere safe: they let you rebuild the question bank.

## Rollback

Render keeps previous deploys: Rollback on `affairz-api` or `affairz-web`. A migration that has run is not rolled back automatically; migrations so far only add things.

## Known limits at launch

- Hindi text is not imported (legacy-font PDFs): the library is English only.
- The 2024 answer key is an unofficial transcription until the commission's key is confirmed; students see that label. 2025 is not loaded until its key is checked.
- No scheduled jobs, alerts or analytics yet. Watch the Render logs and the health check.
