# Affairz owner runbook (one page)

Hosting: Render (API `affairz-api`, website `affairz-web`, database `affairz-db`). Auto-Deploy is off: you deploy by hand. Never put passwords, tokens or API keys in the repository or in chat; set them only in the Render dashboard.

## A. Deploy (every time)
1. Make sure the branch you deploy has the commits you want (the dev branch `claude/admiring-wozniak-19rjx7`, or your default branch after you merge).
2. In Render, deploy `affairz-api` first. Its pre-deploy step runs `prisma migrate deploy`, which applies only the migrations not yet applied and only adds things. If the deploy fails at that step, the old version keeps running; read the log and stop.
3. Deploy `affairz-web` after the API is healthy.
4. Run the smoke check (section C).

## B. First time only, or after a database reset
1. On `affairz-api` set `ADMIN_EMAIL`, `ADMIN_PASSWORD` (long, unique) and optionally `ADMIN_NAME`.
2. In the API service Shell run `pnpm db:seed`. It creates the subject catalogue and your owner account as `SUPER_ADMIN`, and restores that account if it was demoted or disabled.
3. Delete `ADMIN_PASSWORD` from the environment.
4. Settings to confirm: `WEB_ORIGINS` = the website address (https, no trailing slash); the website's `VITE_API_URL` = the API address plus `/api/v1`. The API refuses to start in production with a short or placeholder secret, or a localhost/http origin.

## C. Smoke check (after every deploy), from the repository root
```
node scripts/smoke-check.mjs https://affairz-api.onrender.com/api/v1 https://affairz-web.onrender.com
```
All lines must say PASS. Optional student checks: set `SMOKE_STUDENT_EMAIL` and `SMOKE_STUDENT_PASSWORD` in your own shell first. Then by hand: open the website, open a PYQ, answer one practice question, sign in as a student and confirm there is no Admin menu, sign in as yourself and open Admin, System.

## D. Rollback
- Render keeps earlier deploys: use Rollback on `affairz-api` and `affairz-web`.
- A migration that has run is not undone by a rollback. So far all migrations only add things (tables, columns, indexes, role values), so the older code keeps working with the newer database.
- If the data itself is wrong, restore from a database backup into a scratch database first, never straight over production.

## E. Backups
Check once that the database plan keeps backups and for how long. Do one test restore into a scratch database before launch. Keep the import JSON files and `data/` (git-ignored) safe; they are your source of content.

## F. Daily check (about 5 minutes)
1. Admin, System: all lines healthy, last import and last answer times recent.
2. Admin, Audit log: scan the last day for actions you do not recognise.
3. Admin, Overview: new students, answers saved, nothing stuck in review.
4. Publish the day's edition through Admin, Review queue (import, approve, Publish approved).
5. External uptime monitor on `/api/v1/health` (set one up; nothing alerts you otherwise).

## G. If something looks wrong
- Site down or health failing: check the Render logs for the API, then Rollback.
- A wrong question or answer is live: Admin, PYQs (or news), set it back to draft or archive it; students stop seeing it at once.
- A suspect account: Admin, Students, Disable account (reversible; answers are kept).
- Locked out as admin: set `ADMIN_EMAIL` and `ADMIN_PASSWORD` again and run `pnpm db:seed`, then remove the password.

## H. Known limits at launch
English only; the 2024 answer key is shown as unofficial; 2025 not loaded; no alerts or scheduled jobs; screen-reader checks not run.
