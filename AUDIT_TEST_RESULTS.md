# Affairz audit: test results

Run date: 2026-12-18. Environment: **local audit environment** (own Postgres database `affairz_audit`, API on :4100, web on :5174), built from this repository at the commit that contains this file. Nothing was run against production. Every result below was produced by the scripts in `tests/audit/` and the unit suites; raw output is reproduced here, not paraphrased. Where a step failed, the failure is a finding, not an environment problem, unless stated.

## Summary

| Suite | Result |
|---|---|
| 15 user journeys (UI-driven, 27 steps) | 25 pass, 2 fail |
| API security and reliability checks | 47 of 50 pass |
| Browser crawl (6 viewports light + 2 dark, anonymous/student/admin) | 272 page loads, 0 uncaught exceptions, 0 failed network requests, 0 pages with horizontal overflow; console/API errors only on the intentional access-denied loads of `/admin` (401/403) |
| Unit tests: API (Vitest) | 134 passed |
| Unit tests: web (Vitest) | 71 passed |
| Toolkit tests (pytest) | 281 passed (run earlier in this session) |
| Typecheck and lint (all packages) | clean |
| Existing Playwright e2e (`tests/e2e`) | **not run**: its login helper uses `getByPlaceholder("Email")`, `"Password"` and a "Continue" button; the current login form has labels and no placeholders, so it is stale (see finding F12) |

## 1. Journey results

Admin steps ran at 1440 px, student steps in a 390 px touch emulation. "API only" means the UI offers no way to do it and the API was used instead.

| # | Journey | Step | Result | What actually happened |
|---|---|---|---|---|
| 1 | Admin creates a current affairs article | Admin signs in through the login form and reaches the control room | **PASS** |  |
| 1 | Admin creates a current affairs article | Admin fills the Create article form and saves a draft | **PASS** | draft saved and listed |
| 1 | Admin creates a current affairs article | New article starts as DRAFT / DRAFT | **PASS** | DRAFT/DRAFT |
| 2 | Admin assigns subjects and topics | Admin can assign subjects and topics to the article from the CMS UI | **FAIL** | The Create/Edit article form has no subject or topic control (selects: Verification status filter, Publication status filter, Examination filter, Article source, Content kind, Article examination). Subjects can only be s |
| 2 | Admin assigns subjects and topics | Workaround: subject and topic assigned through the API (PATCH /admin/news/:id) | **PASS** | API only |
| 3 | Admin connects relevant PYQs | Admin opens the Mapping desk, picks the article, searches PYQs and saves a mapping | **PASS** | linked: 2099 · SINGLE_CORRECT [AUDIT TEST] Which Article of the Con |
| 4 | Admin verifies and publishes the article | Admin verifies then publishes the article from the CMS list | **PASS** | VERIFIED/PUBLISHED |
| 5 | Student logs in and discovers the article | Student signs in on a 390px phone through the login form | **PASS** |  |
| 5 | Student logs in and discovers the article | Student finds the newly published article through search in Current Affairs | **PASS** |  |
| 6 | Student reads the article and its important facts | Student opens the article and sees summary, body and Important facts | **PASS** | No Important facts section (article had no facts) |
| 7 | Student opens related PYQs | Student sees the mapped PYQ under Related PYQs and opens it | **PASS** |  |
| 10 | Student bookmarks content | Student bookmarks the PYQ ("Save PYQ") | **PASS** |  |
| 8 | Student solves questions | Student solves a PYQ in the solve flow and picks an option | **PASS** |  |
| 9 | Student receives feedback and explanations | Student receives right/wrong feedback and an explanation after answering | **PASS** | incorrect |
| 8 | Student solves questions | Student runs a Practice session (10 questions) and answers one | **PASS** |  |
| 10 | Student bookmarks content | Student saves the article from the article page and it persists after reload | **PASS** |  |
| 11 | Student checks practice history and progress | Profile shows saved items, recent attempts and progress | **PASS** | profile text length 3285 |
| 11 | Student checks practice history and progress | Practice progress page (/study → My progress) loads | **PASS** |  |
| 11 | Student checks practice history and progress | Flashcards flip and quiz tabs work on the Study page | **PASS** |  |
| 12 | Admin edits and archives content | Admin edits the published article headline via Edit / preview | **PASS** |  |
| 12 | Admin edits and archives content | Admin archives the article and the public can no longer open it | **FAIL** | public GET returned 200 |
| 13 | Admin reviews an imported content batch | Admin opens the Review queue and the pending article batch | **PASS** |  |
| 14 | Admin approves and rejects content | Admin approves a pending item (the form insists on a subject) and rejects another with a note | **PASS** | approve and reject both worked; dialogs: ; article batches now [{"PENDING":1,"APPROVED":0,"REJECTED":1},{"PENDING":0,"APPROVED":2,"REJECTED":1},{"PENDING":0,"APPROVED":7,"REJECTED":0}] |
| 14 | Admin approves and rejects content | Approving the placeholder-summary item is blocked by the server | **PASS** | refused with 400 |
| 14 | Admin approves and rejects content | A schema-invalid import file is refused with a clear message | **PASS** | 400 with issue list |
| 15 | Admin evaluates news-to-PYQ relevance | Admin judges a news-to-PYQ pair on the Mapping desk (Not related) and sees it recorded | **PASS** |  |
| 15 | Admin evaluates news-to-PYQ relevance | Evaluation tab lists runs and opens the seeded run | **PASS** |  |

### Journey verdicts

| # | Journey | Verdict |
|---|---|---|
| 1 | Admin creates a current affairs article | PASS |
| 2 | Admin assigns subjects and topics | FAIL in UI (works only through the API) |
| 3 | Admin connects relevant PYQs | PASS |
| 4 | Admin verifies and publishes the article | PASS |
| 5 | Student logs in and discovers the article | PASS |
| 6 | Student reads the article and its important facts | PASS |
| 7 | Student opens related PYQs | PASS |
| 8 | Student solves questions | PASS |
| 9 | Student receives feedback and explanations | PASS |
| 10 | Student bookmarks content | PASS |
| 11 | Student checks practice history and progress | PASS |
| 12 | Admin edits and archives content | PARTIAL: edit works, archive button is broken (F1) |
| 13 | Admin reviews an imported content batch | PASS |
| 14 | Admin approves and rejects content | PASS |
| 15 | Admin evaluates news-to-PYQ relevance | PASS |

Journey 6 note: the workflow article was created without important facts, so the step confirms the page renders and records that the "Important facts" section is absent when there are none. Seeded articles with facts (e.g. the Fundamental Duties explainer) were checked in the screenshots and the crawl.

## 2. Security and reliability checks (`tests/audit/security.cjs`)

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
| S22b | OBSERVATION: article practice questions carry an aiDrafted flag to students (intended as a label; confirm it is wanted) | PASS | present in /news/:id |
| S23 | Direct URL of 2 unpublished PYQs returns 404 | PASS | 404,404 |
| S24 | PYQ list exposes no correctOptionId / explanation before an attempt | **FAIL** |  |
| S25 | PYQ detail exposes no correct answer or explanation before an attempt | **FAIL** |  |
| S26 | Practice session questions carry no answer or explanation | PASS |  |
| S27 | Current-affairs quiz carries no answer or explanation | PASS |  |
| S28 | Study feed carries no answer key | PASS |  |
| S29 | Unpublished question draft text never appears in student-facing responses | PASS | 1 drafts held |
| S30 | Answer is revealed only after a submitted attempt (/practice/check returns the key for the submitted answer) | PASS |  |
| S31 | Saving an attempt requires sign-in (401) | PASS |  |
| S32 | A second student sees none of the audit student's bookmarks | PASS | student A 15215b vs B 45b |
| S33 | A second student sees none of the audit student's attempts | PASS | {"success":true,"data":[]} |
| S34 | Second student's stats are zero (not the audit student's) | PASS | {"success":true,"data":{"total":0,"correct":0,"accuracy":0}} |
| S35 | Deleting a bookmark as another student does not remove the first student's bookmark | PASS | delete status 404 |
| S36 | Student cannot read the admin per-student audit view | PASS |  |
| S37 | Malformed / hostile query inputs never return 500 or a stack trace | **FAIL** | malformed id=500 malformed pyq id=500 unknown uuid=404 SQL-ish search=200 huge page=200 negative page=200 unknown route=404 unknown admin route=404 |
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
| S48 | Auth endpoints are rate-limited (429 after repeated attempts) | PASS |  |
| S49 | OBSERVATION: the same limiter also covers /auth/me, so a valid signed-in student is throttled once 50 auth calls per 15 minutes per IP are used | PASS | /auth/me after the limit = 429 |

"PASS" on an OBSERVATION row means the observed behaviour was confirmed, not that it is desirable (see findings F5 and F6).

### Failed security checks explained

- **S24 / S25** (F5): the public `GET /pyqs` and `GET /pyqs/:id` responses include `explanationEn`. The correct option id is not returned, but an explanation usually states the answer. Real extracted PYQs have no explanation, so today this affects admin-written explanations only; the web UI was not checked for whether it hides the field until an answer is submitted.
- **S37** (F4): `GET /news/not-a-uuid` and `GET /pyqs/zzz` return HTTP 500 instead of 400/404. No stack trace or SQL is leaked (S47 passes), but it is an unhandled invalid-id path.

## 3. Browser crawl (`tests/audit/crawl.cjs`)

Both accounts signed in through the real login form. Per viewport: anonymous (8 pages), student (10 pages plus the blocked `/admin`), admin (10 admin tabs plus 5 student pages). Viewports: 375, 390, 768, 1024, 1440, 1920 (light) and 390, 1440 (dark). Total 272 page loads, 297 screenshots (full page, JPEG).

| Role | Page | Loads | Median load (ms) | h1 count | Unnamed controls | Unlabelled inputs | Targets under 32 px (max) |
|---|---|---|---|---|---|---|---|
| admin | admin-evaluation | 8 | 450 | [1] | 0 | 0 | 1 |
| admin | admin-mapping-desk | 8 | 447 | [1] | 0 | 0 | 1 |
| admin | admin-news-cms | 8 | 461 | [1] | 0 | 0 | 30 |
| admin | admin-overview | 8 | 1264 | [1] | 0 | 0 | 1 |
| admin | admin-pyq-editor | 8 | 439 | [1] | 0 | 0 | 201 |
| admin | admin-question-drafts | 8 | 455 | [1] | 0 | 0 | 1 |
| admin | admin-review-queue | 8 | 445 | [1] | 0 | 0 | 12 |
| admin | admin-sources | 8 | 444 | [1] | 0 | 0 | 13 |
| admin | admin-students | 8 | 442 | [1] | 0 | 0 | 1 |
| admin | admin-subjects-topics | 8 | 450 | [1] | 0 | 2 | 1 |
| admin | as-admin-home | 8 | 1024 | [1] | 0 | 0 | 3 |
| admin | as-admin-news | 8 | 1008 | [1] | 0 | 0 | 1 |
| admin | as-admin-news-detail | 8 | 1031 | [1] | 0 | 0 | 1 |
| admin | as-admin-pyq-detail | 8 | 1009 | [1] | 0 | 0 | 1 |
| admin | as-admin-pyqs | 8 | 1000 | [1] | 0 | 0 | 2 |
| anonymous | admin-blocked | 8 | 1003 | [1] | 0 | 0 | 3 |
| anonymous | home | 8 | 1024 | [1] | 0 | 0 | 3 |
| anonymous | login | 8 | 1447 | [1] | 0 | 0 | 3 |
| anonymous | news | 8 | 988 | [1] | 0 | 0 | 1 |
| anonymous | practice | 8 | 1011 | [1] | 0 | 0 | 6 |
| anonymous | profile-blocked | 8 | 974 | [1] | 0 | 0 | 1 |
| anonymous | pyqs | 8 | 989 | [1] | 0 | 0 | 2 |
| anonymous | signup | 8 | 974 | [1] | 0 | 0 | 3 |
| student | admin-blocked | 8 | 1014 | [0] | 0 | 0 | 1 |
| student | home | 8 | 1441 | [1] | 0 | 0 | 3 |
| student | news | 8 | 1019 | [1] | 0 | 0 | 1 |
| student | news-detail | 8 | 1010 | [1] | 0 | 0 | 1 |
| student | patterns | 8 | 994 | [1] | 0 | 0 | 1 |
| student | practice | 8 | 1008 | [1] | 0 | 0 | 7 |
| student | profile | 8 | 1115 | [1] | 0 | 0 | 6 |
| student | pyq-detail | 8 | 1002 | [1] | 0 | 0 | 1 |
| student | pyq-solve | 8 | 997 | [1] | 0 | 0 | 1 |
| student | pyqs | 8 | 988 | [1] | 0 | 0 | 2 |
| student | study | 8 | 997 | [1] | 0 | 0 | 3 |

Load times are the local dev server (unminified Vite) plus a local API and include a 0.4 s settle delay, so they are an upper bound on perceived render time, not a production performance measurement.

## 4. Visual and UX inspection notes

Screenshots: `docs/audit/screenshots/` (selection of 49; the full set of 297 is regenerated by `tests/audit/crawl.cjs`). Observations from looking at them:

- **Typography:** one display face (Bricolage Grotesque) for headings and one text face; hierarchy is clear on mobile (hero, card titles, metadata). Long article bodies on a phone use generous line height.
- **Colour and buttons:** consistent blue primary, dark pill for primary admin actions, outlined pills for secondary. Dark mode (390 and 1440) follows the device setting and keeps contrast; no unreadable pairs were seen in the dark screenshots examined (student home, question solve).
- **Mobile navigation:** bottom tab bar (Home, News, PYQs, Practice, Study) plus header with streak and avatar; reachable and consistently placed. In full-page screenshots the fixed bar appears mid-page; that is a capture artefact, not a layout bug.
- **Cards and lists:** news cards are well structured (source chip, subject, title, summary, "Asked as", question count). **At 1440 and 1920 px the news list occupies only the left half of the content area (one column of cards with an empty right half)**, which wastes space (F10).
- **Forms:** the admin News CMS "Create article" form uses internal field names (`headlineEn`, `summaryHi`, `originalUrl`) as placeholders with no visible labels, so it is usable only by someone who knows the schema (F9).
- **Empty / loading / error states:** skeleton loaders on page load; empty states exist ("Verified content will appear here once it is published"; "No verified related PYQs yet"). The access-denied screen for `/admin` has no h1 and issues the admin API calls before it knows the user is not an admin (F7).
- **Hindi typography:** **could not be evaluated on the student side**, because no student screen ever renders Hindi (F3). Hindi inputs on admin forms render with the same font stack.
- **Accessibility signals (automated, partial):** every page has exactly one h1 except the access-denied screen; no images without alt; no buttons or links without an accessible name; two unlabelled inputs on the Subjects & topics desk; the admin PYQ editor has up to 201 interactive targets under 32 px high (option rows) at some widths; `<html lang>` is always `en` (F8). This is not a full WCAG audit: no screen-reader or keyboard-only pass was done.

## 5. Findings (ordered by severity)

### F1 (Medium): Archive button on a published article does nothing
The News CMS "Archive" button sends `POST /admin/news/:id/archive`, a route that does not exist (404). The API archives with `DELETE /admin/news/:id`. After clicking, the article stayed VERIFIED/PUBLISHED and publicly readable (journey 12). Observed by network capture.

### F2 (Medium): Subjects and topics cannot be assigned to an article in the CMS UI
The create/edit form has no subject or topic control; only the import review screen (and the API `subjectIds`/`topicIds`) can set them. A CMS-created article therefore shows no subject on student pages unless set via the API (journey 2).

### F3 (Medium): Hindi is stored and editable but never shown to students
The student app keeps `language` fixed to English with no switch (`apps/web/src/main.tsx`), `preferredLanguage` on the user is never used, and PYQ `questionHi`/option `textHi` are not rendered. Seeded Hindi article text (headline, summary, content) is unreachable from the UI. The requested "English/Hindi experience" does not exist for students.

### F4 (Low-Medium): Malformed ids return HTTP 500
`GET /news/not-a-uuid`, `GET /pyqs/zzz` return 500 (no leak, but should be 400/404).

### F5 (Medium): Public PYQ responses include `explanationEn` before an attempt
`GET /pyqs` and `GET /pyqs/:id` return the explanation, which normally reveals the answer. The correct option id is correctly withheld. Practice and quiz endpoints withhold both.

### F6 (Medium): Auth rate limit also throttles `/auth/me`
`/api/v1/auth` is limited to 50 requests per 15 minutes per IP and `/auth/me` runs on each full page load. During the audit a single browser session exhausted it (HTTP 429 on login and `/auth/me`, and the UI then looked signed out). Students behind a shared IP (hostel, institute, mobile carrier NAT) are at risk. Suggest limiting only login/register and keying by account or IP+email.

### F7 (Low): Access-denied `/admin` screen
Anonymous and student visits fire admin API calls (401/403 in the console) and the page has no h1. Server-side protection is correct; this is polish.

### F8 (Low): `<html lang>` is always `en`
Matters once Hindi content is shown.

### F9 (Low): Admin forms rely on schema field names as placeholders
No visible labels in the News CMS create form; two unlabelled inputs on Subjects & topics; many sub-32 px targets in the PYQ editor.

### F10 (Low): News list uses half the width on desktop
One column of cards at 1440/1920 px with an empty right half.

### F11 (Info): Import batches imported over the API show "unnamed file"
Batches show kind, time and counts but not the uploader; a batch without `file.name` is "unnamed file".

### F12 (Info): Existing Playwright e2e suite is stale
Its login helper targets placeholders and a "Continue" button that no longer exist. Not run; it would fail at login.

### F13 (Info): Flashcard progress is stored on the device
The Study page says so; progress does not follow the student to another device.

### F14 (Info): Admin-created PYQ papers have no marking scheme
The synthetic paper shows "No marking scheme set, scored 1 for right and 0 otherwise". Imported official papers get the exam scheme.

### F15 (Info): Daily newspaper editions were not seeded
The edition page (`/news/edition/:paper/:date`) and `/news/editions` exist but need an ARTICLE import carrying an `edition` block; the audit seed does not include one, so that route was not exercised in the browser.

### F16 (Info): aiDrafted flag is sent to students on article practice questions
`/news/:id` includes `"aiDrafted":true` per practice question; presumably used for a label. Confirm it is intended.

## 6. What was not tested

- Production (`affairz-web.onrender.com`): not reachable for account creation from the build environment and not modified. Results above describe the same code in the local audit environment. Production data, performance, Render cold starts and the live CORS configuration were not tested.
- Real student traffic, load, concurrency and the Python toolkit/Gemini pipeline (separately covered by 281 toolkit tests).
- Full accessibility (screen reader, keyboard-only, contrast measurements), real devices and browsers other than headless Chromium.
- Daily editions UI (see F15), the Patterns page beyond loading, sound effects, streak logic beyond display.

