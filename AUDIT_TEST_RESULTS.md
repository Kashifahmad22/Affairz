# Affairz audit: test results (after remediation)

Run date: 2026-12-18. Environment: **local audit environment** (own Postgres database `affairz_audit`, API on :4100, web on :5174) built from the remediated branch `claude/admiring-wozniak-19rjx7`. **Nothing was run against production.** Every result below was produced by the scripts in `tests/audit/` and the unit suites and is reproduced, not paraphrased.

This file replaces the original pre-remediation results. The original numbers are kept in the "Before" column so the two runs can be compared; the original raw report is in git history (commit `0fc13fd`). The fixes themselves are described in `AUDIT_REMEDIATION_REPORT.md`.

## Summary: before and after

| Suite | Before (original audit) | After remediation |
|---|---|---|
| User journeys (UI-driven) | 25 of 27 steps pass, 2 fail (J2, J12) | **26 of 26 steps pass, 0 fail** (the J2 workaround step was replaced by a real UI step) |
| API security and reliability checks | 47 of 50 pass (S24, S25, S37 fail) | **51 of 51 pass** (S48 and S49 re-specified for the new limiter, S49b added, S22b now asserts the flag is gone) |
| Browser crawl (anonymous / student / admin) | 272 loads, 0 overflow, console errors only on intentional 401/403 on `/admin` | **374 loads** (9 viewport/theme runs in English + 3 in Hindi: 375, 390, 768, 1024, 1440, 1920 light; 390 and 1440 dark; 390, 768, 1440 Hindi). 0 horizontal overflow, 0 page errors, 0 failed or error API responses (the 401/403 on `/admin` for signed-out and student users no longer occur) |
| Daily edition journey (F15) | not exercised | **9 of 9 pass** on a labelled synthetic edition |
| Unit tests: API (Vitest) | 134 passed | **159 passed (23 files)** |
| Unit tests: web (Vitest) | 71 passed | **117 passed (19 files)** |
| Toolkit tests (pytest) | 281 passed | **281 passed** |
| Typecheck, lint, production build | clean | **clean** (`pnpm typecheck`, `pnpm lint`, `pnpm build`) |
| Playwright e2e (`tests/e2e`) | not run (stale login selectors) | **15 of 15 pass**: 12 responsive smoke runs (375, 768, 1024, 1440) including the new English/Hindi switch test, and 3 authenticated workflow tests (admin CMS/PYQ/mapping/evaluation, student read/bookmark/solve/denied, admin import review) |
| Database migrations | n/a | **No schema change was made**, so no new migration; `prisma migrate deploy` applied cleanly on a fresh audit database |

Honest notes on these numbers:
- The journey, security and edition scripts were run against a database freshly built from the migrations and seeds. Two selectors in the audit script itself (journey 13, which picks the pending batch in the Review queue) needed adjusting after the remediation changed how batches are titled, and the journey 14 step consumed the pending batch, so the final 26/26 run was made on the same database after a rebuilt-database run that showed those two selector failures (J13 and J14) and nothing else. No product code changed between those runs.
- The Playwright e2e config used a local executable path for Chromium (`playwright.local.config.ts`, git-ignored); the committed `playwright.config.ts` is unchanged.
- The web package still has no DOM test environment: unit tests render to static markup. Interaction behaviour (language switching, tabs, forms) is covered by the Playwright runs, not by unit tests.

## 1. Finding status (original IDs)

See `AUDIT_REMEDIATION_REPORT.md` for root causes, files and tests. Result of re-verification here:

| ID | Original severity | Re-verified by | Status |
|---|---|---|---|
| F1 | Medium | J12 archive step; API test: archived article gone from list, search, detail, bookmarks, related | **FIXED** |
| F2 | Medium | J2 UI step (subject and topic persist); API validation tests | **FIXED** |
| F3 | Medium | Hindi crawl (3 viewports), e2e language test, unit tests; **partial coverage**: news practice questions and Study/Practice chrome stay English (limitation L1) | **FIXED with limitation** |
| F4 | Low-Medium | S37 and 32-call malformed-id sweep | **FIXED** |
| F5 | Medium | S24, S25 and a 10-endpoint answer-exposure sweep | **FIXED** |
| F6 | Medium | S48, S49, S49b and 6 limiter tests | **FIXED** |
| F7 | Low | crawl (no 401/403 for signed-out/student on `/admin`), e2e assertion of zero admin requests | **FIXED** |
| F8 | Low | crawl `lang` = `hi` on all 102 Hindi loads, `en` on all 272 English loads; e2e | **FIXED** |
| F9 | Low | crawl: 0 unlabelled inputs, 0 unnamed buttons; PYQ editor small targets 201 to 1 | **FIXED (residual small links, L3)** |
| F10 | Low | screenshots 1024/1440/1920; no overflow | **FIXED** |
| F11 | Info | unit test of `batchTitle`; API returns uploader | **FIXED (files without a stored name stay "Untitled import")** |
| F12 | Info | 15 of 15 e2e tests pass | **FIXED** |
| F13 | Info | documented decision (section 4 of the remediation report) | **DOCUMENTED, not changed** |
| F14 | Info | API tests: scheme persisted, validated, scored; official scheme preserved | **FIXED** |
| F15 | Info | `tests/audit/editions.cjs` 9 of 9 | **VERIFIED** |
| F16 | Info | S22b: `aiDrafted` absent from student responses | **FIXED (decision documented)** |

## 2. Journey results (`tests/audit/workflows.cjs`)

Admin steps ran at 1440 px, student steps in a 390 px touch emulation.

| # | Journey | Step | Result | What actually happened |
|---|---|---|---|---|
| 1 | Admin creates a current affairs article | Admin signs in through the login form and reaches the control room | **PASS** |  |
| 1 | Admin creates a current affairs article | Admin fills the Create article form and saves a draft | **PASS** | draft saved and listed |
| 1 | Admin creates a current affairs article | New article starts as DRAFT / DRAFT | **PASS** | DRAFT/DRAFT |
| 2 | Admin assigns subjects and topics | Admin assigns a subject and a topic to the article in the CMS form and they persist | **PASS** | subjects: Indian Polity & Governance; topics: Constitution |
| 3 | Admin connects relevant PYQs | Admin opens the Mapping desk, picks the article, searches PYQs and saves a mapping | **PASS** | linked: 2099 · SINGLE_CORRECT [AUDIT TEST] Which Article of the Con |
| 4 | Admin verifies and publishes the article | Admin verifies then publishes the article from the CMS list | **PASS** | VERIFIED/PUBLISHED |
| 5 | Student logs in and discovers the article | Student signs in on a 390px phone through the login form | **PASS** |  |
| 5 | Student logs in and discovers the article | Student finds the newly published article through search in Current Affairs | **PASS** |  |
| 6 | Student reads the article and its important facts | Student opens the article and sees summary, body and Important facts | **PASS** | No Important facts section (article had no facts) |
| 7 | Student opens related PYQs | Student sees the mapped PYQ under Related PYQs and opens it | **PASS** |  |
| 10 | Student bookmarks content | Student bookmarks the PYQ ("Save PYQ") | **PASS** |  |
| 8 | Student solves questions | Student solves a PYQ in the solve flow and picks an option | **PASS** |  |
| 9 | Student receives feedback and explanations | Student receives right/wrong feedback and an explanation after answering | **PASS** | correct |
| 8 | Student solves questions | Student runs a Practice session (10 questions) and answers one | **PASS** |  |
| 10 | Student bookmarks content | Student saves the article from the article page and it persists after reload | **PASS** |  |
| 11 | Student checks practice history and progress | Profile shows saved items, recent attempts and progress | **PASS** | profile text length 3468 |
| 11 | Student checks practice history and progress | Practice progress page (/study → My progress) loads | **PASS** |  |
| 11 | Student checks practice history and progress | Flashcards flip and quiz tabs work on the Study page | **PASS** |  |
| 12 | Admin edits and archives content | Admin edits the published article headline via Edit / preview | **PASS** |  |
| 12 | Admin edits and archives content | Admin archives the article and the public can no longer open it | **PASS** | public GET = 404 |
| 13 | Admin reviews an imported content batch | Admin opens the Review queue and the pending article batch | **PASS** |  |
| 14 | Admin approves and rejects content | Admin approves a pending item (the form insists on a subject) and rejects another with a note | **PASS** | approve and reject both worked; dialogs: confirm: Archive "[AUDIT TEST] Workflow article 1797592689006 (edited)"?  Students will n; article batches now [{"PENDING":0,"APPROVED":3,"REJECTED":0},{"PENDING":0,"APPROVED":3,"REJECTED":0},{"PENDI |
| 14 | Admin approves and rejects content | Approving the placeholder-summary item is blocked by the server | **PASS** | refused with 400 |
| 14 | Admin approves and rejects content | A schema-invalid import file is refused with a clear message | **PASS** | 400 with issue list |
| 15 | Admin evaluates news-to-PYQ relevance | Admin judges a news-to-PYQ pair on the Mapping desk (Not related) and sees it recorded | **PASS** |  |
| 15 | Admin evaluates news-to-PYQ relevance | Evaluation tab lists runs and opens the seeded run | **PASS** |  |

All 15 journeys pass. Journey 6 renders the article without an "Important facts" list when the article has none; seeded articles with facts were checked in the crawl screenshots.

## 3. Security and reliability checks (`tests/audit/security.cjs`)

| ID | Check | Result | Detail |
|---|---|---|---|
| S01 | Admin login returns role ADMIN, student login returns role STUDENT | PASS |  |
| S02 | Unauthenticated requests to every admin GET endpoint return 401 | PASS |  |
| S03 | Student token on every admin GET endpoint returns 403 | PASS |  |
| S04 | Admin token on the same endpoints returns 200 | PASS |  |
| S05 | Student token on admin write endpoints returns 403 (not 400/500, so the role check runs before validation) | PASS |  |
| S06 | Unauthenticated admin write attempts return 401 | PASS |  |
| S07 | Student-only endpoints (bookmarks, attempts, stats, progress, /auth/me) return 401 without a token | PASS | 401,401,401,401,401 |
| S08 | Public registration ignores a role field: new account is STUDENT | PASS | status 201 role STUDENT |
| S09 | Self-registered account cannot reach admin APIs | PASS |  |
| S10 | Duplicate email (different case) is rejected with 409 | PASS | status 409 |
| S11 | Short password is rejected (400) | PASS | status 400 |
| S12 | Invalid email is rejected (400) | PASS |  |
| S13 | Wrong password and unknown email give the same 401 message (no account enumeration) | PASS |  |
| S14 | /auth/me never returns passwordHash | PASS |  |
| S15 | Garbage bearer token returns 401 | PASS |  |
| S16 | Admin token forged with a different secret is rejected | PASS |  |
| S17 | Unsigned (alg=none) token is rejected | PASS |  |
| S18 | Student token with the payload edited to role ADMIN is rejected | PASS |  |
| S19 | Public news feed shows no draft, pending, rejected, archived or unapproved import articles | PASS |  |
| S20 | Direct URL of 6 unpublished articles returns 404 to the public | PASS | 404,404,404,404,404,404 |
| S21 | related-pyqs of unpublished articles is not served | PASS | 200,200,200,200,200,200 |
| S22 | Published article detail (with practice questions) exposes no answer key, sourceText, reviewer or AI flag | PASS |  |
| S22b | Remediated F16: internal aiDrafted metadata is not sent to students | PASS | absent from /news/:id |
| S23 | Direct URL of 2 unpublished PYQs returns 404 | PASS | 404,404 |
| S24 | PYQ list exposes no correctOptionId / explanation before an attempt | PASS |  |
| S25 | PYQ detail exposes no correct answer or explanation before an attempt | PASS |  |
| S26 | Practice session questions carry no answer or explanation | PASS |  |
| S27 | Current-affairs quiz carries no answer or explanation | PASS |  |
| S28 | Study feed carries no answer key | PASS |  |
| S29 | Unpublished question draft text never appears in student-facing responses | PASS | 1 drafts held |
| S30 | Answer is revealed only after a submitted attempt (/practice/check returns the key for the submitted answer) | PASS |  |
| S31 | Saving an attempt requires sign-in (401) | PASS |  |
| S32 | A second student sees none of the audit student's bookmarks | PASS | student A 13242b vs B 45b |
| S33 | A second student sees none of the audit student's attempts | PASS | {"success":true,"data":[]} |
| S34 | Second student's stats are zero (not the audit student's) | PASS | {"success":true,"data":{"total":0,"correct":0,"accuracy":0}} |
| S35 | Deleting a bookmark as another student does not remove the first student's bookmark | PASS | delete status 404 |
| S36 | Student cannot read the admin per-student audit view | PASS |  |
| S37 | Malformed / hostile query inputs never return 500 or a stack trace | PASS | malformed id=404 malformed pyq id=404 unknown uuid=404 SQL-ish search=200 huge page=200 negative page=200 unknown route=404 unknown admin route=404 |
| S38 | Invalid JSON body returns 400 with no stack trace | PASS | status 400 |
| S39 | Oversized request body is refused (413) | PASS | status 413 |
| S40 | Invalid import document is refused with 400 and issues listed | PASS |  |
| S41 | Submitting an option that does not belong to the question is refused (400) | PASS | status 400 |
| S42 | Publishing a PYQ without an answer key is refused (409) | PASS | status 409 |
| S43 | javascript: URLs are refused in article links | PASS | status 400 |
| S44 | Security headers present (helmet): nosniff, frame protection, no x-powered-by | PASS | nosniff=nosniff xfo=SAMEORIGIN powered=null |
| S45 | CORS does not echo an untrusted origin | PASS | ACAO=null |
| S46 | Config and source files are not served by the API | PASS | 404,404,404,404,404 |
| S47 | Errors do not leak SQL, file paths or stack traces | PASS | {"success":false,"error":{"message":"Route not found"}} |
| S48 | Repeated failed logins for one account are rate-limited (429 after about 10 failures) | PASS |  |
| S49 | Remediated F6: /auth/me is not throttled after the login limiter trips | PASS | /auth/me after the limit = 200 |
| S49b | Remediated F6: a different account on the same IP can still sign in while one account is locked | PASS | student login = 200 |

## 4. Daily editions (`tests/audit/editions.cjs`)

Synthetic edition dated 2099-01-05 for each paper, labelled `[AUDIT TEST] Synthetic edition. Not a real ... edition.`, seeded by `pnpm audit:seed:editions` (own-wording evergreen facts, no newspaper text).

| Step | Result | Detail |
|---|---|---|
| API lists the synthetic edition for both papers | **PASS** | 2 editions |
| Edition page opens, shows the audit label and the daily snapshot | **PASS** | label visible |
| Answers and model structures are not in the page before asking | **PASS** | no blank answer / model structure before reveal |
| Student can reveal a fill-in-the-blank answer on request | **PASS** | answer shown after click |
| Student can reveal the Mains model structure on request | **PASS** | structure shown after click |
| Second paper edition opens (The Indian Express) | **PASS** |  |
| News page can browse paper, month and day down to the edition | **PASS** | synthetic month listed |
| Hindi mode shows the English-only note on the edition page | **PASS** | html lang=hi |
| No failed API calls or script errors during the edition journey | **PASS** |  |

## 5. Browser crawl (`tests/audit/crawl.cjs`)

Per viewport: anonymous (8 pages), student (10 pages plus the blocked `/admin`), admin (10 admin tabs plus 5 student pages). Full-page screenshots; a selection is in `docs/audit/screenshots/`.

| Role | Page | Loads | Median load (ms) | h1 | Unnamed buttons | Unlabelled inputs | Targets under 32 px (max) |
|---|---|---|---|---|---|---|---|
| admin | admin-evaluation | 11 | 441 | [1] | 0 | 0 | 1 |
| admin | admin-mapping-desk | 11 | 448 | [1] | 0 | 0 | 1 |
| admin | admin-news-cms | 11 | 457 | [1] | 0 | 0 | 12 |
| admin | admin-overview | 11 | 1235 | [1] | 0 | 0 | 1 |
| admin | admin-pyq-editor | 11 | 449 | [1] | 0 | 0 | 1 |
| admin | admin-question-drafts | 11 | 438 | [1] | 0 | 0 | 1 |
| admin | admin-review-queue | 11 | 440 | [1] | 0 | 0 | 3 |
| admin | admin-sources | 11 | 446 | [1] | 0 | 0 | 1 |
| admin | admin-students | 11 | 442 | [1] | 0 | 0 | 1 |
| admin | admin-subjects-topics | 11 | 452 | [1] | 0 | 0 | 1 |
| admin | as-admin-home | 11 | 1029 | [1] | 0 | 0 | 3 |
| admin | as-admin-news | 11 | 1002 | [1] | 0 | 0 | 1 |
| admin | as-admin-news-detail | 11 | 1005 | [1] | 0 | 0 | 1 |
| admin | as-admin-pyq-detail | 11 | 1004 | [1] | 0 | 0 | 1 |
| admin | as-admin-pyqs | 11 | 999 | [1] | 0 | 0 | 2 |
| anonymous | admin-blocked | 11 | 975 | [1] | 0 | 0 | 1 |
| anonymous | home | 11 | 1028 | [1] | 0 | 0 | 3 |
| anonymous | login | 11 | 1455 | [1] | 0 | 0 | 3 |
| anonymous | news | 11 | 983 | [1] | 0 | 0 | 1 |
| anonymous | practice | 11 | 999 | [1] | 0 | 0 | 6 |
| anonymous | profile-blocked | 11 | 958 | [1] | 0 | 0 | 1 |
| anonymous | pyqs | 11 | 980 | [1] | 0 | 0 | 2 |
| anonymous | signup | 11 | 964 | [1] | 0 | 0 | 3 |
| student | admin-blocked | 11 | 998 | [1] | 0 | 0 | 2 |
| student | home | 11 | 1487 | [1] | 0 | 0 | 4 |
| student | news | 11 | 1012 | [1] | 0 | 0 | 2 |
| student | news-detail | 11 | 1008 | [1] | 0 | 0 | 2 |
| student | patterns | 11 | 985 | [1] | 0 | 0 | 2 |
| student | practice | 11 | 1009 | [1] | 0 | 0 | 8 |
| student | profile | 11 | 1094 | [1] | 0 | 0 | 6 |
| student | pyq-detail | 11 | 1008 | [1] | 0 | 0 | 2 |
| student | pyq-solve | 11 | 999 | [1] | 0 | 0 | 2 |
| student | pyqs | 11 | 994 | [1] | 0 | 0 | 3 |
| student | study | 11 | 997 | [1] | 0 | 0 | 4 |

Overall median load 992 ms, 95th percentile 1423 ms (local dev server, unminified, includes a 0.4 s settle delay; not a production performance measurement). Before: every page had one h1 except the blocked `/admin` screen (0 h1), 2 unlabelled inputs on Subjects & topics, up to 201 undersized targets in the PYQ editor. After: one h1 on every page including the access-denied screen, 0 unlabelled inputs, 0 unnamed buttons, 0 images without alt, at most 12 undersized targets on any page.

## 6. Playwright end-to-end (`tests/e2e`)

Run with the local Chromium: `pnpm exec playwright test -c playwright.local.config.ts` (the local config only adds the browser path). Results: 12 smoke tests (mobile 375, tablet 768, laptop 1024, desktop 1440; dashboard overflow and console errors, navigation, English/Hindi switch with `<html lang>` and persistence) and 3 authenticated workflow tests all passed. The first re-run of the smoke suite caught a **real regression** introduced by the new language switch: at 768 px the signed-out header overflowed by 17 px. It was fixed (tighter header gaps below 1024 px) and re-verified in the crawl at 768 px English and Hindi.

## 7. Visual notes

- News list at 1440 px now flows day groups into two columns, so single-article days no longer leave the right half empty; mobile and tablet are unchanged. Reading order is column-first (a design trade-off noted in the remediation report).
- Hindi renders with correct Devanagari shaping and line height in headlines, summaries and article bodies (390, 768, 1440 screenshots). Fields without Hindi fall back to English with a small "English" tag.
- Dark mode (390, 1440) crawled with no overflow or errors; contrast was inspected on sampled screens only, not measured.

## 8. What was not tested

- **Production** (`affairz-web.onrender.com`): NOT TESTED and not touched. Render cold starts, live CORS and real Postgres behaviour are unverified.
- Real devices and browsers other than headless Chromium; screen-reader and keyboard-only passes (automated signals only); measured colour contrast; load and concurrency.
- Account-level language sync is covered by API tests only; the web change that calls `PATCH /auth/me` was not exercised against a real signed-in switch in the browser.
- AI drafting tests that call an external model (the toolkit suite uses fakes; the 281 tests pass).

