# Hosted audit report: isolated Render audit stack

Date: 2026-12-20. Status: **for owner review. No sign-off, no clean-up done.**
Scope: the isolated stack from `render.audit.yaml` only (`affairz-audit-api`, `affairz-audit-web`, `affairz-audit-db`). Production (`affairz-api`, `affairz-web`, `affairz-db`) was not touched. All data is synthetic (`[AUDIT TEST]`, years 2098/2099).

## 1. Commits

| Commit | What | On the audit stack |
|---|---|---|
| `0f8ef2a` | Hardened `render.audit.yaml`, stack procedure | deployed first |
| `724d289` | Disallowed origin returns 403, not 500; auth rate limits key on the real client address (`CLIENT_IP_HEADER`); audit blueprint sets `cf-connecting-ip` | deployed (403 and rate-limit behaviour confirmed live) |
| `21387fa` | `prisma/audit/token.ts`: guarded audit-token script | not deployed (the Shell copy was typed in by hand) |

Production's `render.yaml` was **not** changed.

## 2. Method and limits of this hosted audit

- Hosted checks were run from a sandbox through a proxy that attaches one saved login token to **every** request to the audit API (first the student token, then admin, then student again). Consequences: no anonymous or mixed-role request was possible while a token was saved, and passwords were never available to me. Role tests were done by swapping the token.
- The anonymous admin-route 401 was observed once, before any token was saved.
- Browser checks put the token into browser storage; they did **not** use the login form.
- Local results (section 8) are listed separately and were not repeated against Render.

## 3. Hosted results

### Deployment and connection
| Check | Result | Evidence |
|---|---|---|
| Stack created, all 3 resources live | PASS | Render screens: db Available, api and web Deployed, branch `claude/admiring-wozniak-19rjx7` |
| API health | PASS | `/api/v1/health` 200 `{"status":"ok"}` |
| Migrations | PASS | Render pre-deploy log: all 14 migrations applied to `affairz_audit` |
| Website served and wired to the audit API only | PASS | 200; built bundle references only `affairz-audit-api.onrender.com` |
| Anonymous admin route | PASS | `/admin/imports` 401 (before any token was saved) |
| Seeding | PASS after two fixes | `AUDIT_API_URL` and `pnpm db:seed` were needed first; then `audit:seed` and `audit:seed:editions` completed |

### CORS
| Check | Result | Evidence |
|---|---|---|
| Allowed origin echoed | PASS | `access-control-allow-origin: https://affairz-audit-web.onrender.com` |
| Foreign origin | **FAIL then FIXED/PASS** | Before `724d289`: HTTP 500 (error thrown in the CORS callback). After: 403 on a normal request and on a preflight, no allow header. |

### Rate limiting
| Check | Result | Evidence |
|---|---|---|
| Before fix | **FAIL** | 40 wrong logins for one email, no 429; `ratelimit-remaining` jumped between 6 and 9. The key included `req.ip`, which behind Cloudflare is a rotating edge address. |
| After fix, first retest | PASS with caveat | Rounds: 429 at attempt 11, 17, 11. In the round that tripped at 17 the counter reset at attempt 7. |
| After fix, final retest | PASS | 3 of 3 rounds: exactly 10 failures counted, 429 from attempt 11 on. A fresh email was still evaluated (401). |

The earlier inconsistent round is **not explained**. The limiter keys on client address plus email, so a change of address mid-run would reset the count; my sandbox's outgoing address may have changed, or the Cloudflare header may have been missing on one request so the code fell back to the rotating address. I cannot tell which from outside. `CLIENT_IP_HEADER` itself cannot be read from here; its effect is shown by the behaviour above.

### Admin (admin token)
| Check | Result | Evidence |
|---|---|---|
| Token belongs to the audit admin | PASS | `/auth/me` role ADMIN, same user ID as the audit admin; token not shown |
| Admin lists and dashboard | PASS | 200; counts match the seed (19 articles, 4 PYQs, 6 sources, 6 import batches) |
| CMS create, edit, publish | PASS | draft hidden on public routes; after publish it is VERIFIED/PUBLISHED and visible |
| Archive | PASS | published article visible, then 404 after archive (204) |
| Invalid article | PASS | 400 |
| Marking-scheme paper (2098, 2 marks, -0.5) | PASS | created with two published questions; negative marks above marks rejected 400 |
| Admin browser, desktop and mobile | PASS | all 10 admin tabs, no JS errors, no failed API calls, no horizontal scroll; CMS tab lists the new articles; overview counts equal the API |

### Student (student token)
| Check | Result | Evidence |
|---|---|---|
| Admin routes (6 reads, 3 writes) | PASS | all 403 |
| Student cannot publish, edit or archive | PASS | 403, and the article stayed unchanged |
| Published article visible with edited text | PASS | in list and detail; edited summary present |
| Draft hidden | PASS | absent from lists, detail 404 |
| Archived hidden | PASS | absent from lists, detail 404 |
| Related PYQs of hidden articles | PASS | empty list |
| No internal fields in student responses | PASS | `correctOptionId`, `correctLabel`, `sourceText`, `structuredData`, reviewer fields, `passwordHash` absent from news, PYQ, practice, catalogue, editions, own-data routes; practice and PYQ list payloads carry no answers |
| Answer reveal only after an attempt | PASS | API (`/practice/check`, news check) and browser (desktop and mobile) |
| PYQ attempt, wrong/right/skip/foreign option/unknown question | PASS | scored, 400, 404 as expected |
| Negative marking | **PASS** | PYQ mode: wrong = -0.5, correct = +2, skip = 0; practice mode wrong = 0; progress moved by +1.5 and repeat attempts were not double counted |
| Daily edition (2099-01-05) | PASS | loads, no answer keys |
| Student pages, desktop and mobile | PASS | 8 pages, 200, no JS errors, no failed API calls, no horizontal scroll, `/admin` shows "Editors only" |

### Security probes (no token needed)
| Check | Result | Evidence |
|---|---|---|
| Security headers (HSTS, nosniff, frame, CSP, referrer) | PASS | present; no `x-powered-by` |
| Malformed IDs | PASS | 404, no stack trace |
| Malformed JSON | PASS | 400, no stack |
| 2 MB body | PASS | 413 |
| Unknown route and method | PASS | 404 JSON |
| Self-registration cannot set ADMIN | PASS | `role: ADMIN` in the request produced a STUDENT |
| No account enumeration at login | PASS | identical 401 and message for wrong password and unknown email |
| `/auth/me` leaks no password hash | PASS | |
| Search strings `'`, `%`, `<script>` | PASS | 200, nothing reflected |
| Search string `" OR 1=1 --` | PASS at the edge, app untested | Cloudflare returned its own 403 block page. The application never saw it, so its own handling was not exercised hosted. |

## 4. BLOCKED or not tested

| Item | Status | Why |
|---|---|---|
| Browser sign-in through the real login form | **BLOCKED / untested** | passwords were never available to me; browser sessions used an injected token |
| Full anonymous and mixed-role security matrix (the repo's `tests/audit/security.cjs`) | BLOCKED | needs the credentials file; only the probes above were possible. Suggested follow-up: run it inside the audit API Shell with `AUDIT_API=http://localhost:10000/api/v1` (note: bypasses Cloudflare, so skip its rate-limit group there) |
| Real official PYQs on the hosted stack | not tested | the audit database holds synthetic PYQs only |
| AI drafting | not tested | no AI keys on this stack by design |
| Hindi UI | not in scope | the student UI is English-only |
| Several API instances | not tested | rate-limit counters live in memory, so each instance would keep its own |
| Load, performance, accessibility audits | not run | outside this pass |

## 5. Defects

| ID | Defect | Status |
|---|---|---|
| H1 | Disallowed origin returned HTTP 500 | fixed in `724d289`, verified hosted |
| H2 | Login rate limit never tripped behind Cloudflare and Render | fixed in `724d289` (needs `CLIENT_IP_HEADER`), verified hosted on the audit stack only |
| H3 | One earlier retest round reset its counter mid-run | open, cause unproven (see section 3) |

## 6. Release blockers and risks

1. **Production still has H2.** `render.yaml` does not set `CLIENT_IP_HEADER`, so production's login limit is probably as ineffective as the audit stack was. Before release: confirm production sits behind Cloudflare, set `CLIENT_IP_HEADER=cf-connecting-ip` there, deploy `724d289`, and repeat the 10-failure test. Not done: production was off limits.
2. **Login form in a browser is untested.**
3. **Hosted anonymous/mixed-role matrix not run** (section 4).
4. **Rate limiting depends on a header.** If a deployment is not behind Cloudflare, the header is absent and the code falls back to the proxy-reported address. If a future host lets callers set that header, it could be forged; set it only where every request passes the CDN.
5. **Render billing.** A "Payment failed" banner showed on all three resources. Unpaid invoices can suspend services.
6. **Single instance, in-memory limits.** Scaling out weakens the login limit.
7. **Edge blocking of search text.** Cloudflare returns a 403 page for some search strings (for example ones containing `" OR 1=1 --`). Probably harmless; a student searching such text would see a block page.

## 7. Cleanup items (not done, awaiting your approval)

- The saved network secret on the environment currently holds a **student** login token for the audit API. Delete it when the audit ends.
- Synthetic data added during this pass: three `[AUDIT TEST] CMS round trip` articles (one published, one draft, one archived), the 2098 marking-scheme paper with two questions, attempts on the audit student, and one throwaway account created by the self-registration probe (`AUDIT TEST role probe`).
- At the end of the audit, delete `affairz-audit-web`, `affairz-audit-api`, `affairz-audit-db` (this removes all of the above). Production is unaffected.

## 8. Local results (separate; not rerun against Render)

| Check | Result |
|---|---|
| API test suite | PASS, 161 tests (includes new tests for the 403 and the client-address logic) |
| Web test suite | PASS, 94 tests |
| Typecheck and lint, all packages | PASS |
| Earlier local audit scripts and browser runs | see `AUDIT_TEST_RESULTS.md`; not repeated in this pass |

## 9. Recommendation

**Not ready to call production-ready.** Everything that could be checked on the isolated stack passed after the two fixes: access control, publishing, hidden drafts and archives, answers only after an attempt, scoring with negative marking, admin and student screens on desktop and mobile. Before a production release: close blocker 1 (apply and verify the rate-limit fix on production, with your approval), test the real login form in a browser, and run the full anonymous/mixed-role matrix inside the audit Shell. Nothing here changes production, and no clean-up has been done.
