# B6.6 regression and status report

**Status: draft for owner review. Not committed, not pushed.**
Run on 2026-12-22 against local `HEAD` `97f02e6` (remote branch `a68fcb6`). Local development database only. Nothing was run against production or Render.

## Regression results

| Check | Result |
|---|---|
| Typecheck (all four packages) | Passed |
| Lint (all four packages) | Passed |
| Build (all four packages) | Passed |
| Web unit and DOM tests | 552 passed, 62 files |
| API tests | 228 passed, 33 files |
| Playwright (full suite, API restarted first) | 153 passed, 6 skipped, 0 failed (about 2.5 minutes) |
| `apps/web/src/pages/Profile.tsx` against `440d6a2` | Empty diff |
| Leftover test students afterwards | 0 |

How the Playwright figure was confirmed: the full suite was started four times on 2026-12-22. Run 1 (line reporter) gave 153 passed, 6 skipped, 0 failed. Run 2 (JSON reporter) exited 0 but its output was not captured, so I count it as no more than a pass signal. Run 3 (list reporter) was started while run 2 was still finishing, so two runs shared the same ports and the API's in-memory sign-up limit; it was disrupted (34 passed, 52 did not run) and I discard it as evidence either way. Run 4 (list reporter) was started only after nothing else was running and gave 153 passed, 6 skipped, 0 failed; it is the source for the skipped-test names below.

## The six skipped Playwright tests

All six are in `tests/e2e/shell.spec.ts` and are skipped by the test itself, at run time, by viewport width. None is skipped for a missing database, missing credentials or a failure. The shell projects run at 390, 768, 1024 and 1440 px wide (`playwright.config.ts` lines 15 to 18).

| # | Test and project | Skip condition in the test | Reason given in the test |
|---|---|---|---|
| 1 | `shell.spec.ts:160` "admin shell › keyboard: arrows move between sections on a wide screen", **shell-tablet** (768 px) | `width < 1024` | The sidebar is a drawer at this width; its keyboard behaviour is covered in the drawer test. |
| 2 | same test, **shell-mobile** (390 px) | `width < 1024` | same |
| 3 | `shell.spec.ts:173` "drawer: opens, traps focus, closes with Esc to its button, and closes on choosing a section", **shell-desktop** (1440 px) | `width >= 1024` | No drawer at laptop width and above. |
| 4 | same test, **shell-laptop** (1024 px) | `width >= 1024` | same |
| 5 | `shell.spec.ts:195` "drawer: the whole page behind it is inert and hidden from assistive technology, and comes back exactly on close", **shell-desktop** (1440 px) | `width >= 1024` | No drawer at laptop width and above. |
| 6 | same test, **shell-laptop** (1024 px) | `width >= 1024` | same |

So each of the three tests is skipped at the widths where its subject (the wide sidebar, or the drawer) does not exist, and is designed to run at the other widths. I did not separately list those passing counterparts; the run had 0 failures.

Other `test.skip` calls exist in the suite but did not trigger in this run, because their conditions were false: published article, past question, current-affairs questions and a weak subject were present in the dev database, and the seeded admin credentials were present in `.env`. A fresh database or a missing `.env` would skip those tests.

## What was and was not verified

- Automated checks cover the markup, keyboard behaviour, axe checks and API behaviour. They do **not** verify what a screen reader says.
- **Manual screen-reader validation has not happened.** Every row in `docs/ACCESSIBILITY_MANUAL_QA.md` is `NOT RUN`. No row is `PASS`. No claim of accessibility verification is made.
- The NVDA + Firefox (E1) and VoiceOver + Safari macOS (E4) runs are the owner's to do. The other combinations stay `NOT RUN` unless the owner runs them.

## Where B6 stands

| Item | State |
|---|---|
| B6.1 test fix and stable question order | Done, pushed |
| B6.2 Login tabs keyboard and ARIA | Done, pushed |
| B6.3 one subject rule | Done, pushed |
| B6.4 full progress history, 500,000-row ceiling, `truncated` flag | Done, pushed |
| B6.5 manual screen-reader checklist | Written (`97f02e6`, local only); **not run, not blocked, not closed** |
| B6.6 final regression | Done (this report) |
| B6.6 `docs/DESIGN_SYSTEM.md` update | Done in the working tree, uncommitted, awaiting review |

**Phase B is not declared closed.** B6.5 stays open until the owner's manual results are recorded and the owner explicitly decides.

## Open items

1. Owner runs E1 and E4 and reports the spoken output.
2. Results are recorded in `docs/ACCESSIBILITY_MANUAL_QA.md`. Any failure is documented and brought for approval before a fix.
3. Owner reviews the documentation, then decides when to commit and push `97f02e6` and the documentation.
4. Owner decides on closing B6.5 and Phase B.

## Boundaries kept

No application code or tests changed. `97f02e6` not pushed. Nothing committed or pushed. The four planning documents remain untracked. No production, Render or production-database access.
