# Affairz: audit remediation report

Date: 2026-12-18. Branch: `claude/admiring-wozniak-19rjx7`. Scope: the 16 findings (F1 to F16) from `AUDIT_TEST_RESULTS.md` as first published in commit `0fc13fd`. Verification detail: `AUDIT_TEST_RESULTS.md` (the "after" results). Deferred work: `POST_MVP_BACKLOG.md`.

**Release verdict: CONDITIONAL PASS** (section 9). No release-critical finding is open locally, but the remediated build has not run on a hosted environment, so that remains an explicit acceptance condition.

**Production was not touched.** No production database access was used or available, no production account was created, nothing was seeded or deployed to production, and no secret was printed or committed. All runs used the local development database and the separate local `affairz_audit` database. The isolated Render audit stack was deliberately not created.

## 0. Scope correction: Hindi is not part of the MVP

The first remediation pass delivered an English/Hindi student switch (F3, F8). That was outside the intended MVP, so it was removed. F3 and F8 are now **DEFERRED PRODUCT SCOPE**, not release blockers, and the Hindi student experience is item B3 in `POST_MVP_BACKLOG.md`.

**Removed (student-facing only):** the header language switch and its logic (`lib/language.ts`, `useLanguage.tsx` and tests), Hindi rendering and Devanagari styling in student pages and components, the inline `<html lang>` script, `PATCH /auth/me` and its test (`preferences.test.ts`), `questionHi`/`textHi` in `GET /practice/session`, Hindi crawl runs, the e2e language test, the edition-journey Hindi step and the Hindi screenshots. Student pages are back to the English-only state of the base commit.

**Preserved:** all Hindi database columns and stored translations (no schema change, no data deleted), admin-side Hindi fields, `GET /auth/me` (still returns `preferredLanguage`), and the dormant `i18n.ts` / `language` prop plumbing that existed before the audit.

**Kept (unrelated remediation):** F1 archive fix, F2 subject/topic assignment, F4 id validation, F5 answer and explanation protection, F6 auth limits, F7 admin gate, F9 labelled fields, F10 two-column news layout, F11 uploader names, F12 e2e repair, F14 paper scheme, F15 edition seed, F16 `aiDrafted` removal, the 768 px header overflow fix, and the 44 px / 40 px touch targets in `LatestEditions` and `NewsBrowser`. Their tests all still pass.

## 1. Summary

| | Count |
|---|---|
| Findings in the original audit | 16 (F1 to F16) |
| Fixed in code with regression tests | 11 (F1, F2, F4, F5, F6, F7, F9, F10, F11, F12, F14) |
| Deferred product scope (not release blockers) | 2 (F3 Hindi student experience, F8 `<html lang>` for Hindi; see section 0) |
| Decision documented, behaviour deliberately not changed | 1 (F13) |
| Fixed as an audit-only addition / verified | 1 (F15: seed and journey script, 8 of 8 pass) |
| Fixed by removing the data from responses, decision documented | 1 (F16) |
| Still open | 0 findings; 4 limitations (section 7) |

Schema changes: none, so no migration. API contract changes are listed in section 6.

## 2. Findings, one by one

Format: original severity, root cause, files, fix, regression tests, remaining limits. Paths are under the repository root.

### F1 (Medium) Archive button did nothing
- **Root cause:** the web mutation posted to `POST /admin/news/:id/archive`, a route that never existed; the API archives with `DELETE /admin/news/:id` (a soft delete: `publicationStatus=ARCHIVED`).
- **Fix:** UI now calls `DELETE` behind a confirmation that says students lose access, shows success/error, and an archived article offers "Publish again" (existing `POST /:id/publish`, which also sets VERIFIED: existing behaviour, unchanged). API untouched.
- **Files:** `apps/web/src/pages/AdminNewsDesk.tsx`, `apps/web/src/pages/adminNews.ts`.
- **Tests:** `apps/api/src/adminCms.test.ts` (archived article disappears from the public list, search, `/news/:id` 404, the student's bookmarks, similar and related lookups; still in the admin list as ARCHIVED; republish restores; `POST /archive` is 404); `apps/web/src/pages/adminNews.test.ts` (request shape); journey 12 in `tests/audit/workflows.cjs` (passes).
- **Before / after:** archive left the article public (journey 12 FAIL) / public GET 404 after archive (PASS).

### F2 (Medium) No subject or topic control in the News CMS
- **Root cause:** the form only had one examination select. The API already accepted `subjectIds`, `topicIds`, `examinationIds` but did not validate them.
- **Fix:** checkbox groups for examinations, subjects, and topics (topics filtered by chosen subjects; unchecking a subject drops its topics); assignments reload on edit and show in list rows. Server side: new validation returns 400 for an unknown subject, topic or examination or a topic outside the chosen subjects; a patch is checked against the stored ids it omits.
- **Files:** `apps/api/src/modules/news/classification.ts` (new), `apps/api/src/modules/news/adminRoutes.ts`, `apps/web/src/pages/AdminNewsDesk.tsx`, `apps/web/src/pages/adminNews.ts`.
- **Tests:** `adminCms.test.ts` (persist, reload, orphan-topic 400, student detail shows classification); journey 2 now passes through the UI.
- **Contract change:** a `PATCH` that changes only `subjectIds` and would orphan a stored topic now returns 400 (previously accepted silently).

### F3 (Medium) Hindi never reached students: DEFERRED PRODUCT SCOPE
- **Decision:** Hindi was never part of the current Affairz MVP, so this is not a defect and not a release blocker. The student experience is English only. The earlier implementation (language switch, account language sync, Hindi rendering) was removed in the scope correction (section 0).
- **Preserved:** the Hindi database fields, stored translations and admin-side capabilities. Nothing was deleted and there was no schema change. `GET /auth/me` still returns `preferredLanguage`.
- **Tracked in:** `POST_MVP_BACKLOG.md` item B3 (Hindi student experience).

### F4 (Low-Medium) Malformed identifiers returned HTTP 500
- **Root cause:** `:id` values reached Prisma unvalidated; Postgres raised an invalid-uuid error.
- **Fix:** one shared `uuidParams(router)` applied to every router (public detail routes answer 404, others 400); `middleware/error.ts` maps Prisma validation and P2023/P2006/P2007/P2020 to 400, P2001/P2015/P2018 to 404, and unknown errors to a generic 500 that never leaks internals; bad `year`, `subjectId`, `topicId` query values are 400.
- **Files:** `apps/api/src/lib/uuidParams.ts` (new), `middleware/error.ts`, and the routers in `modules/{news,pyq,bookmarks,practice,imports,mappings,eval,sources,admin,catalog}`.
- **Tests:** `apps/api/src/hardening.test.ts` (public 404 sweep, 32-call student/admin 400 sweep checking no database text, error-handler unit test); audit S37.

### F5 (Medium, educational integrity) Explanations exposed before an attempt
- **Root cause:** the single shared `publicPyqSelect` included `explanationEn/Hi`, so every endpoint embedding PYQs (list, detail, related, similar, bookmarks, attempt history, practice) returned them.
- **Fix:** removed from the shared select at its single source, so no endpoint can diverge. Explanations and the correct option come only from the submit/check endpoints after an attempt. Decision for DESCRIPTIVE (Mains) questions, which have no options and no attempt workflow: `GET /pyqs/:id` still returns the model answer for published descriptive questions only (`descriptiveModelAnswer()`), never the list or other endpoints. Attempt history and bookmarks no longer carry explanations (the web reads them from the check reply).
- **Files:** `apps/api/src/lib/publicProjections.ts`, `modules/pyq/routes.ts`, `modules/bookmarks/routes.ts`, `modules/practice/{routes,sessionRoutes}.ts`, `modules/news/routes.ts`.
- **Tests:** `hardening.test.ts` sweeps 10 endpoints that return PYQ data and asserts no explanation or answer key on an MCQ (and that the MCQ really appears in at least 5 of them, so the sweep cannot pass by finding nothing); a test that `/practice/check` and `/news/practice/:id/check` still return key and explanation after an attempt; audit S24 and S25 now pass.
- **Academic check:** after-attempt feedback unchanged and still correct (tests assert both).

### F6 (Medium) Auth rate limit throttled `/auth/me`
- **Root cause:** one flat limiter (50 requests per 15 minutes per IP) wrapped the whole `/auth` router; every page load calls `/auth/me`.
- **Fix:** `middleware/authLimits.ts`. `GET /auth/me` is never limited. Login: 10 failed attempts per IP plus normalised email per 15 minutes, plus a looser ceiling of 200 failures per IP (shared hostel, college or carrier IPs); only failures count. Register: 30 per hour per IP, separate budget. 429 with `Retry-After` and `retryAfterSeconds`. All overridable with `AUTH_LOGIN_*` / `AUTH_REGISTER_*` env variables with safe defaults.
- **Files:** `apps/api/src/middleware/authLimits.ts` (new), `modules/auth/routes.ts`, `server.ts`.
- **Tests:** `apps/api/src/authLimits.test.ts` (25 `/me` calls unthrottled; one locked account does not lock another on the same IP; email normalisation; per-IP ceiling; register separate); audit S48, S49, S49b.
- **Limitation L2:** counters are in process memory (per instance; reset on restart). An attacker rotating IPs gets 10 tries per IP per account; add a global per-account signal later (backlog B4).

### F7 (Low) Access-denied `/admin`
- **Root cause:** the admin shell ran admin queries and `/auth/me` before knowing the role; the denied screen had no heading.
- **Fix:** `AdminGate` decides first; only an admin mounts `AdminShell` (which holds all queries). Signed-out users make no request at all; the denied screen has an h1, an alert explanation, and "Sign in" (with `?next=/admin`) or "Back to home".
- **Files:** `apps/web/src/pages/Admin.tsx`. **Tests:** `Admin.test.tsx` (`resolveAdminAccess`, `AdminGate` never calls the shell for non-admins, `AdminDenied`); e2e asserts zero `/api/v1/admin` requests for a signed-out visitor; the crawl shows no 401/403 any more.

### F8 (Low) `<html lang>` always `en`: DEFERRED PRODUCT SCOPE
- Only matters once a Hindi student experience exists. With an English-only MVP `<html lang="en">` is correct. Tracked with B3 in `POST_MVP_BACKLOG.md`.

### F9 (Low) Admin form labels, validation, targets, keyboard
- **Fix:** reusable accessible `Field` component (visible label, hint, error, `aria-invalid`, `aria-describedby`, "(required)" marker) used across the News CMS, PYQ editor, Mapping desk, Sources, Subjects & topics; plain-language validation (the PYQ form no longer throws on invalid JSON); admin tablist is a real `tablist` with roving tabindex and arrow/Home/End keys; targets raised to at least 40 px; a bug where the examination and parent-subject selects shared one state field is fixed; the placeholder that contained real student names was replaced.
- **Files:** `components/Field.tsx` (new), `pages/{Admin,AdminNewsDesk,AdminPyqDesk,MappingDesk}.tsx`, `pages/admin/*.tsx`, `index.css`. **Tests:** `Admin.test.tsx`, `adminNews.test.ts`; crawl: 0 unlabelled inputs, 0 unnamed buttons (before: 2 and 0), PYQ editor undersized targets 201 down to 1.
- **Limitation L3:** at most 12 undersized (under 32 px) inline targets remain on any page (mostly text links and the News CMS filter row); not all were reviewed.

### F10 (Low) Desktop news layout
- **Root cause:** one card column left half of the content width empty on days with one article.
- **Fix:** from 1280 px the day groups flow into two balanced columns (`NewsBrowser.tsx`); phone, tablet and the compact dashboard grid unchanged. Verified at 1024, 1440, 1920 (screenshots, no overflow). Trade-off: reading order is column-first.
- **Also found by e2e:** the signed-out header ran 17 px past the viewport at 768 px; fixed in `Layout.tsx` (header gaps), verified in the English crawl at 768. An earlier language switch had caused it; the switch is gone, the fix is kept.

### F11 (Info) Import batches showed "unnamed file"
- **Fix:** `GET /admin/imports` now returns `createdBy {id, name, email}`; the Review queue title is the stored file name, else "Import by <name or email> on <date>", else "Untitled import (<id prefix>)". No file name is invented. **Files:** `modules/imports/adminRoutes.ts`, `pages/admin/ReviewQueue.tsx`. **Tests:** API test for the fields, `batchTitle` unit test.

### F12 (Info) Stale Playwright suite
- **Fix:** login helper uses `getByLabel('Email')`, the password label and the current "Sign in" button without changing the interface; admin tabs are `role=tab`; form selectors use the new visible labels; nav assertions scoped to the visible main navigation; practice step uses the solve flow; the signed-out `/admin` step asserts the new denied screen and zero admin requests. **Result:** 11 of 11 pass. **Files:** `tests/e2e/authenticated.spec.ts`, `tests/e2e/smoke.spec.ts`.

### F13 (Info) Flashcard progress is device-local
- **Decision:** not required for the MVP and not changed. The Study page already tells the student progress stays on the device. A synced version needs a new table and API plus a conflict rule, which is a schema change and a separate piece of work (`POST_MVP_BACKLOG.md`, important improvement 1). No silent database change was made.

### F14 (Info) Admin-created papers had no marking scheme
- **Root cause:** `PYQPaper` already stores `marksPerQuestion`, `negativeMarks`, `markingNote` and scoring reads them, but the admin create path never set them; default UPPCS Prelims schemes apply only to imported official papers.
- **Fix:** optional validated fields on `POST`/`PATCH /admin/pyqs` (`marksPerQuestion` > 0, `0 <= negativeMarks <= marksPerQuestion`, `markingNote`, `changeScheme`); UI fieldset with the hint "leave empty if unknown; students then get 1 point per right answer"; an existing paper's scheme is shown read-only and is never changed silently (409 unless `changeScheme: true`); the UPPCS default is not applied to admin papers and no single scheme is assumed for every examination.
- **Files:** `modules/pyq/paperScheme.ts` (new), `modules/pyq/adminRoutes.ts`, `pages/AdminPyqDesk.tsx`. **Tests:** `adminCms.test.ts` (persisted, validated, scored through `/practice/check` as +2 and -0.5, no scheme gives 1 point, official scheme preserved with 409 on conflict, PATCH).
- **Limitation L4:** `PATCH` changes the paper only when examination, year and paper name are all sent (the UI always sends them).

### F15 (Info) Daily editions not exercised
- **Fix (audit-only):** `prisma/audit/seed-editions.ts` (`pnpm audit:seed:editions`) imports one clearly labelled synthetic edition per paper (date 2099-01-05, label "[AUDIT TEST] Synthetic edition. Not a real ... edition.", own-wording evergreen facts, example.org links) through the real admin API; `reset.ts` removes them. `tests/audit/editions.cjs` verifies the edition API, the page and its label, that answers and model structures are absent before asking, the reveal of a blank answer and of the Mains model structure and month/day browsing. **8 of 8 pass.** Synthetic editions are never presented as genuine.

### F16 (Info) `aiDrafted` exposed to students
- **Decision:** the student web never used the flag; it was internal review metadata. It is removed from the `/news/:id` practice-question select (single place). A student-facing "AI-assisted" label is a product and transparency question, not an engineering default; if wanted, add a dedicated boolean from a reviewed-and-approved state rather than exposing the raw drafting flag (backlog). **Test:** `hardening.test.ts` and audit S22b.

## 3. Additional product-quality review (documented, not implemented)

Evaluated against the product vision (current affairs, PYQ connections, practice, revision): content provenance and freshness, mapping accuracy, difficulty and relevance, explanation quality, duplicate prevention, AI-draft review, revision workflow, admin efficiency. Findings and a prioritised list are in `POST_MVP_BACKLOG.md`. Highlights: no second-reviewer rule for AI-drafted questions; article duplicate prevention relies on headlines; no spaced revision of wrong answers; Hindi gaps for news practice questions; per-instance auth counters. None of these needed a large feature build in this sprint, and no PYQs, sources or trends were invented.

## 4. Verification (summary; detail in `AUDIT_TEST_RESULTS.md`)

| Gate | Before | After |
|---|---|---|
| API tests | 134 | 157 passed (22 files) |
| Web tests | 71 | 94 passed (17 files) |
| Toolkit tests | 281 | 281 passed |
| Typecheck, lint, production build | clean | clean |
| Playwright e2e | not run | 11 of 11 passed |
| Journeys | 25 of 27 | 26 of 26 |
| Security checks | 47 of 50 | 51 of 51 |
| Crawl | 272 loads | 272 loads (8 English runs), 0 overflow, 0 errors, 0 failed requests |
| Daily edition journey | not tested | 8 of 8 |

NOT TESTED: production, real devices and browsers other than headless Chromium, screen readers, measured colour contrast, load, a Hindi student experience (deferred).

## 5. Agents used

The lead (this session) inspected the repository, set file ownership, ran the integration, fixed the cross-cutting items itself (F12, F15, the 768 px overflow, the news layout fix, the audit-script updates, documentation) and made the release decision. Four specialist sub-agents worked in the same working tree with disjoint file ownership; shared files were never edited at the same time. Two ran in parallel first (backend and UI), then the other two after the files they needed were free. No agent committed; the lead reviewed the reports and ran the full gates.

| Agent | Responsibility | Result |
|---|---|---|
| 1 Security and Backend | F4, F5, F6, F11 (API half), F16 | 15 new API tests, 149 passing at hand-off |
| 2 Admin CMS | F1, F2, F9 (News CMS), F14 | 8 new API tests and web tests, 157 passing at hand-off |
| 3 Student Experience and i18n | F3, F8 | Output reverted in the scope correction (section 0); both findings deferred |
| 4 UI/UX and Accessibility | F7, F9 (other desks), F10, F11 (web half) | 85 web tests passing at hand-off; F10 not visually checked by the agent (the lead checked) |

**Integration issues:** (1) the language switch added to the header caused a real 17 px overflow at 768 px that no unit test could catch (found by the e2e suite, fixed by the lead; the fix stays, the switch is gone); (2) the UI agent's first F10 change (a third column) did not fix single-article days, found by looking at the 1440 screenshot, replaced by the two-column flow; (3) the e2e suite had to be rewritten against the new labels from several agents' changes; (4) two audit-script selectors were stale after the batch title change; (5) a TypeScript error in one agent's in-progress test file disappeared once the other agent finished (no action needed); (6) agents could not run API tests in parallel because the suite shares one development database, so API work was serialised.

## 6. API contract changes

- `explanationEn` and `explanationHi` are gone from all PYQ objects except `GET /pyqs/:id` for DESCRIPTIVE questions.
- `aiDrafted` is gone from `practiceQuestions` on `GET /news/:id`.
- Malformed ids return 404 (public) or 400 (admin and mutation routes) instead of 500.
- Auth limits: `GET /auth/me` unthrottled; login limited per IP plus email on failures; register separate; 429 body carries `retryAfterSeconds`.
- `GET /admin/imports` rows include `createdBy`.
- `PATCH`/`POST /admin/news` validate subject/topic/examination ids (400); `POST`/`PATCH /admin/pyqs` accept the optional paper scheme fields; coded 400/409 errors now return their message.

## 7. Remaining limitations

- **L1** Hindi student experience is deferred product scope (F3, F8), not a limitation of the English MVP; see `POST_MVP_BACKLOG.md` B3.
- **L2** Auth throttling counters are per API instance and in memory.
- **L3** Up to 12 undersized inline targets per page; no screen-reader or keyboard-only pass.
- **L4** Admin PYQ `PATCH` updates the paper only when examination, year and paper name are all sent.
- **L5** The remediated build has not been run on Render or any hosted environment.

## 8. Skills used

Honest account: in this remediation phase **no Skill-tool skill was invoked**. The available list was reviewed (including `engineering:code-review`, `engineering:testing-strategy`, `design-superpowers:design-review`, `frontend-design`, `superpowers:verification-before-completion`) and the work followed their intent manually: the lead personally reviewed the security-critical code (rate limiter, id validation, projection change), ran every gate itself rather than trusting agent reports, and checked UI results from screenshots. The design skills used in earlier sessions (frontend-design and related) were not re-invoked; existing components and `DESIGN.md` conventions were reused and no visual design was changed beyond the two layout fixes.

## 9. Release verdict: CONDITIONAL PASS

- Security, educational integrity (answers and explanations), reliability (malformed input) and the core student and admin journeys have no open release blocker locally, all re-verified by independent test layers.
- Accepted, non-critical limitations: L1 to L4.
- Condition: L5. Before inviting real students the remediated build must be exercised on a hosted environment (the isolated audit stack), and the content fact-checks listed in `POST_MVP_BACKLOG.md` B2 must be done by the owner.

## 10. Next steps before creating the isolated Render audit stack

1. Review this branch (the Changes panel or `git log 0fc13fd..HEAD`) and decide whether to accept L1 to L4.
2. Decide the student-facing "AI-assisted" label question (F16) (Hindi is out of MVP scope, B3).
3. Review `render.audit.yaml` (untested Blueprint): service names, plan, region, `WEB_ORIGINS` for the audit web URL, and a fresh `JWT_SECRET`.
4. Confirm the audit stack will have its own database (never the production one) and that `AUDIT_CONFIRM_REMOTE=<db host>` is set only on that stack's shell.
5. After the stack exists: run `pnpm audit:accounts` and `pnpm audit:seed` (and `pnpm audit:seed:editions`) from its shell; send the two generated passwords to the auditor over a private channel; delete the stack when the audit ends.
6. Optionally re-run `tests/audit/*.cjs` with `AUDIT_WEB` and `AUDIT_API` pointing at the stack to produce the first hosted results.
