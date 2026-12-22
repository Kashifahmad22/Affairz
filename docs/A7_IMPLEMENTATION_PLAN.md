# A7 implementation plan: break up dense files

Status: **approved and complete (documentation only). No application code was changed.**

Source: `docs/PRODUCT_EVOLUTION_PLAN.md`, Phase A, A7: "Break up dense files only when a file is touched (no big-bang reformat)."

## What the measurements say

The repository is small: about 6,000 lines of non-test source across `apps/web/src` and `apps/api/src`. The largest file is `apps/api/src/modules/imports/approve.ts` at 325 lines; the next is `news/routes.ts` at 219. No file is large by line count.

What is dense is line width. Files with the most lines over 140 characters:

| File | Lines > 140 chars |
|---|---|
| `pages/AdminPyqDesk.tsx` | 41 |
| `pages/AdminNewsDesk.tsx` | 41 |
| `components/NewsBrowser.tsx` | 40 |
| `pages/admin/ReviewQueue.tsx` | 39 |
| `api/modules/imports/approve.ts` | 38 |
| `pages/Practice.tsx` | 37 |
| `pages/Study.tsx` | 34 |
| `ui/gallery/Gallery.tsx` | 31 |
| `pages/admin/ReviewItem.tsx` | 30 |
| `api/modules/news/routes.ts` | 30 |

Most of these are long Tailwind class strings and inline JSX, not tangled logic.

## Recommendation: A7 is a rule, not a refactor

A standalone A7 pass would touch about ten working files for no visible benefit and a real regression risk. I recommend closing A7 as a documented working rule, with a small amount of tooling, and no mass reshaping.

**The rule (added to `docs/DESIGN_SYSTEM.md` under "Working agreements"):**
1. When a phase B or C task modifies a file, and that file is over 200 lines or has repeated blocks of 5 or more lines, split it as part of that task, in a separate commit before the behavioural change.
2. Split by responsibility (data hook, list, row, form), not by size. Extracted pieces go beside the file, with a test where one exists today.
3. Repeated class strings of 3 or more utilities used 3 or more times become a `ui/` primitive or a named constant, not a new CSS class.
4. No reformat-only commits to files nobody is changing.

**Optional tooling (needs your decision):** a ratchet test like the A6 guard that fails when a touched file grows past its recorded line count, so files can shrink but not grow. It records today's sizes as the allowance. No behaviour change.

## Candidates, in the order they are likely to be touched

These are not scheduled work. They are the files the rule will most likely apply to, by the phase that touches them.

| Phase | File | Likely split |
|---|---|---|
| B2/B3 | `pages/Practice.tsx`, `pages/Study.tsx`, `lib/questionBlocks.ts` | session state hook, question card, result view |
| B1/B2 | `components/NewsBrowser.tsx` | filter bar, list item, empty/loading states |
| C1–C3 | `pages/AdminNewsDesk.tsx`, `pages/AdminPyqDesk.tsx`, `pages/admin/ReviewQueue.tsx`, `ReviewItem.tsx` | list, form, row components under `pages/admin/` |
| C5 | `api/modules/imports/approve.ts` (325 lines) | validate / write / report stages; API behaviour must stay byte-identical |

The API file is the only one with real structure to split. It sits behind the import and approval path, so any split would need the existing 161 API tests plus a before/after fixture comparison, and it should only happen when that module is changed.

## If you want an actual A7 change now (alternative)

One bounded option: split only `AdminPyqDesk.tsx` and `AdminNewsDesk.tsx` (the two densest, both stable) into list/form components with no markup change. Verification would be the A6 computed-style and pixel diff (expected zero differences) plus the existing admin e2e. I do not recommend it before C1, because C1 will rework how those desks are mounted.

## Safeguards (apply to any A7 work)

- No API contract, Prisma schema, roles, auth, tracking, Render or production changes.
- Student UI English-only; Hindi fields and admin Hindi inputs preserved.
- Route URLs, nav labels, light default and dark opt-in unchanged.
- Existing tests stay green; screenshots at 375, 768 and 1440 px in light and dark if any UI file is split; console, network and axe results reported.

## Decisions (approved)

1. **Approach:** A7 is a working rule plus a documentation entry, recorded in `docs/DESIGN_SYSTEM.md` ("Working agreement for dense files (A7)"). No standalone refactor; `AdminPyqDesk` and `AdminNewsDesk` are not split before C1.
2. **Ratchet:** documentation only. No line-count test. Code review and the working rules prevent unnecessary growth.
3. **Create PYQ form height bug:** fixed in C1, not before. It is a known issue and an explicit C1 acceptance criterion: at desktop width the Create PYQ form must not grow with the PYQ list. It must keep a bounded, usable height with a long list (269 rows in the dev database), and a browser test must assert this. The current height of about 49,000 px is a serious usability issue that must be resolved during the admin desk improvements.

Boundaries unchanged: no API, Prisma schema, authentication, roles, tracking, Render or production changes; A6 design-system decisions preserved; student UI English-only; routes and navigation labels preserved.
