# Affairz: post-MVP backlog

Written 2026-12-18 after the audit remediation sprint (see `AUDIT_REMEDIATION_REPORT.md`). Items here were **found but deliberately not built** in the remediation sprint. Nothing here invents exam data: where a feature would need real PYQs, sources or trends, the real data has to come first.

Priority key: **Blocker** = fix before real students rely on the product. **Important** = fix soon after launch. **Future** = product opportunity.

## A. Release blockers (to close before inviting real students)

| # | Item | Why it matters | Suggested next step |
|---|---|---|---|
| B1 | Run the remediated build on an isolated audit stack and have the external auditor repeat the walkthrough | Everything in the remediation report was verified locally only; production behaviour (Render cold start, CORS, real Postgres) is NOT TESTED | Create the stack from `render.audit.yaml`, then follow `AUDIT_HANDOFF.md` |
| B2 | Daily-edition and article **facts need a human check before publishing** (open items from earlier sessions: BEML figure, Indian Express OCR figures, EU FTA timing, J&K seats) | Wrong facts in a prep product damage trust | Owner checks and corrects in the Review queue |
| B3 | **Hindi student experience** (audit findings F3 and F8, deferred product scope): English/Hindi language switch, per-user preference sync (`PATCH /auth/me` on `preferredLanguage`), Hindi rendering of articles, PYQs, options and explanations with English fallback, `<html lang>` that follows the language, Devanagari typography (font fallbacks, line height), Hindi for news practice questions, important facts, daily brief and Study/Practice chrome, Hindi crawl and e2e coverage | Not part of the MVP; a Hindi-first aspirant would be better served later | Hindi columns for articles and PYQs already exist in the database and admin tools. Add `questionHi`/`textHi`/`explanationHi` to `NewsPracticeQuestion` by migration, extend the import format and drafting prompt, then build the switch and the rendering. The first implementation was removed in the scope correction (see git history before that commit) and can serve as a reference |
| B4 | Auth rate-limit counters live in process memory | With more than one API instance each instance keeps its own budget; a restart resets them | Move counters to the database or Redis before scaling beyond one instance (single instance today, so acceptable for the MVP) |

## B. Important improvements

1. **Server-side flashcard progress (F13).** Progress is stored in the browser (`localStorage`). Decision for the MVP: keep it, state the limitation on the Study page (already shown). A synced version needs a `FlashcardProgress` table (userId, itemId, box, dueAt), a small API, and a conflict rule (last write wins per card). Separate piece of work; no schema change was made silently.
2. **Source-level provenance on every PYQ and article card** (publisher, edition/page, retrieval date, reviewer, last verified) visible to admins as a checklist before publish.
3. **Duplicate prevention for articles** (import already flags duplicate PYQs by content hash; articles rely on headline matching). Add a normalised-headline + source + date uniqueness check and a "possible duplicate" badge in the Review queue.
4. **Mapping accuracy loop.** The Evaluation desk records judgements and runs; add a dashboard of precision@k per subject over time and a weekly "disagreement" list for a second reviewer.
5. **AI-drafted question review.** Today approval is per item. Add a second-reviewer rule for AI-drafted questions, a checklist (answer verified against a named source, explanation cites it, no ambiguity) and a rejection-reason taxonomy to feed back into the drafting prompt.
6. **Explanation quality.** Add an admin view of explanations shorter than N words, without a source, or flagged by students ("report a problem" button on the answer screen, stored per question).
7. **Practice feedback and revision.** Spaced repetition for wrong answers (re-surface after 1/3/7 days), a "review mistakes" mode, per-subject accuracy trend, and a weekly summary on the dashboard.
8. **Content freshness.** Show "last verified" and an "outdated" flag; auto-hide current-affairs older than a configurable window from the default feed (still searchable).
9. **Admin efficiency.** Bulk verify/publish with a checklist, keyboard shortcuts in the Review queue, saved filters, and a Review queue sort by "closest to exam relevance".
10. **Admin PYQ editor ergonomics.** Option rows as separate fields instead of the `A|text` textarea; paste-from-PDF assist.
11. **PATCH paper scheme.** PATCH on `/admin/pyqs/:id` changes the paper only when examination, year and paper name are all sent; loading an existing question leaves the scheme inputs blank. Make partial paper updates explicit.
12. **Real-DOM web tests.** The web package has no jsdom/happy-dom, so interaction tests use `renderToStaticMarkup`; add happy-dom (one dev dependency) to test forms and tabs without a browser.
13. **Accessibility audit with assistive technology.** The automated pass found no unlabelled controls after remediation, but screen-reader and keyboard-only passes were not done.
14. **Observability.** Request ids in error responses, structured logs, an uptime check on `/api/v1/health`, and an error-rate alert.
15. **Security hardening.** Dependency audit in CI, token storage review (localStorage vs httpOnly cookie), password reset and email verification, optional 2FA for admin accounts, an admin audit log of publish/archive actions.

## C. Future product opportunities

- Mains answer-writing practice with rubric-based self-evaluation (model answers exist for descriptive PYQs).
- Pattern analytics for syllabus coverage (strictly from imported official PYQs; never predicted questions presented as real).
- Subject and topic mastery maps and a personalised daily plan.
- Other state PCS exams once the UPPCS positioning is solid (the schema already has `Examination`).
- Offline reading and notifications for the daily edition.
- Teacher/mentor workspace with cohort progress (needs a separate role model).

## D. Explicitly out of scope for the MVP

Payments, live classes, community features, and scraping of newspaper or coaching-institute sites (copyright and terms-of-use risk; newspaper text stays local, only own-wording notes are imported).
