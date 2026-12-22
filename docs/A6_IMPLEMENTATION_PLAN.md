# A6 implementation plan: retire the legacy colour aliases

Status: **approved and implemented** (decision 1: `ink`; decision 2: small shifts accepted). Commits A6.1 to A6.5 on the branch. Branch `claude/admiring-wozniak-19rjx7`, after A5 follow-up `cdfd416`.

## 1. What A6 is and is not
A6 replaces every use of the old Tailwind colour names (`slate`, `red`, `amber`, `green`, `emerald`) with the semantic tokens from A2, then deletes the old names. After it, a colour in the app means something (`muted`, `bad-soft`, `ok`) and one edit in `tokens.css` restyles both themes.

Not in A6: layout, spacing, typography, copy, component structure, routes, roles, API, schema, auth, tracking, Render or production. No page is redesigned. A6 should look almost identical to today; every place where it is not identical is listed in section 3 and needs your approval.

## 2. What exists today (measured, not estimated)
- **272 class and variable uses in 34 files** (first estimate of 306 was a miscount) across 22 distinct classes. One `hover:` variant. No `dark:` classes, no dynamically built colour names (so nothing is hidden from a text search).
- Heaviest files: `Study.tsx` 33, `admin/ReviewItem.tsx` 24, `admin/StudentsDesk.tsx` 18, `NewsBrowser.tsx` 18, `Profile.tsx` 16, `Practice.tsx` 16, `Patterns.tsx` 15, `NewsDetail.tsx` 14. Admin desks hold about a third of the total.
- Outside class names: two CSS uses in `index.css` (input placeholder, skeleton gradient), four `bg-[rgb(var(--c-chip))]` arbitrary values and one `accent-[rgb(var(--c-pen))]` that already mean `bg-chip` and `accent-pen`, and one hard-coded `text-[#0f1530]` in `Dashboard.tsx` that is exactly `on-mark`.
- The aliases live in two places that A6 deletes: the `--c-slate-*` / `--c-red-*` / `--c-amber-*` / `--c-green-*` / `--c-emerald-*` lines in both themes of `tokens.css`, and the five colour groups in `tailwind.config.js`.

## 3. The mapping, with the visual change of each row
"Change" is the old light value against the new one. Rows marked identical are a pure rename.

| Old class (uses) | New | Change |
|---|---|---|
| `text-slate-600` (131) | `text-muted` | identical, same variable |
| `text-slate-500` (34) | `text-faint` | identical, same variable |
| `text-slate-700` (14) | **decision 1** | see below |
| `bg-slate-100` (10), `bg-slate-50` (4) | `bg-chip` | 241 245 249 and 248 250 252 become 243 244 249. Barely visible |
| `border-slate-300` (9) | `border-line`, or `border-edge` where the border belongs to a control | lighter hairline for cards and dashed empty states. The control case gets darker, which is intended: it meets 3:1 |
| `border-slate-400` (1), `bg-slate-400` (1) | `border-edge`, `bg-edge` | darker, and the border now passes 3:1 |
| `text-red-700` (28) | `text-bad` | 185 28 28 becomes 190 48 38, slightly lighter and warmer. Contrast re-checked by test |
| `bg-red-50` (21), `bg-red-100` (1) | `bg-bad-soft` | 254 242 242 becomes 250 235 234 |
| `border-red-200` (1) | `border-bad/30` | same hue family |
| `bg-amber-50` (2), `text-amber-800` (2) | `bg-warn-soft`, `text-warn` | identical |
| `bg-amber-100` (1), `border-amber-300` (1), `text-amber-900` (1) | `bg-warn-soft`, `border-warn/40`, `text-warn` | amber-100 lightens, amber-900 lightens slightly |
| `bg-green-50` (1), `bg-emerald-50` (1) | `bg-ok-soft` | 240 253 244 becomes 231 243 239, a little greyer |
| `text-green-800` (2), `text-emerald-800` (1) | `text-ok` | 22 101 52 and 6 95 70 become 10 122 84, a little lighter. Contrast on `ok-soft` re-checked |
| `bg-green-600` (1) | `bg-ok` | 22 163 74 becomes 10 122 84, darker (the Study progress fill) |
| `index.css` placeholder, skeleton | `faint`, `line` and `chip` | placeholder identical, skeleton a shade different |
| `bg-[rgb(var(--c-chip))]` (4), `accent-[rgb(var(--c-pen))]` (1), `text-[#0f1530]` (1) | `bg-chip`, `accent-pen`, `text-on-mark` | identical |

Dark theme follows automatically because the semantic tokens already have dark values; dark is checked as carefully as light.

### Decision 1 for you: `text-slate-700` (14 uses: question text, form labels, some captions)
Today it is a third grey between `muted` and `ink` (light 51 65 85, dark 208 214 233).
- **A (recommended): map to `text-ink`.** Four greys become three (ink, muted, faint), the system stays small. Those 14 pieces of text get slightly darker (higher contrast). I would also check each in context before keeping it.
- **B: add a `body` token with exactly today's values.** Zero visual change, one more token to maintain.

### Decision 2 for you: how strictly "almost identical" is read
The few small shifts above (red, green, slate-50/100) are the cost of using one shared palette instead of two. If you would rather have zero change, I add a few more soft tokens with the old values; I do not recommend it, because that recreates the legacy palette under new names.

## 4. How I would do it (five commits, each green on its own)
1. **Safety net first.** Add a test that scans `src` and fails on any legacy colour class, with a per-file allow-list holding today's counts. It can only shrink, so no batch can add new legacy uses while others are migrated. Capture the "before" snapshot (section 5).
2. **Shared pieces:** `components/` (Field, OptionButton, QuestionBody, AnswerKeyNote, PyqAnswer, NewsBrowser, ActivityGrid, SoundToggle, LatestEditions), `shell/`, `index.css`, plus the arbitrary-value tidy-ups.
3. **Student pages:** Study, Profile, Practice, Patterns, NewsDetail, Dashboard, Login, DailyEdition, Pyqs, Solve, PyqDetail, NewsFeed, EmptySection.
4. **Admin desks:** ReviewItem, StudentsDesk, ReviewQueue, QuestionDraftsDesk, EvaluationDesk, AdminNewsDesk, MappingDesk, AdminPyqDesk, Admin, SourcesDesk.
5. **Retire the aliases:** remove the five groups from `tailwind.config.js` and the legacy lines from both themes in `tokens.css`, empty the allow-list (the guard becomes absolute), update `tokens.test.ts`, `DESIGN_SYSTEM.md` and `DESIGN.md`.

Edits are made by a small script that applies only the table above, with the context-dependent rows (`border-slate-300`, `text-slate-700`) done by hand after looking at each line. I review the full diff before each commit.

## 5. How I would prove nothing broke
- **Computed-style diff:** a script opens 12 student and admin pages at phone, tablet and desktop, in light and dark, and records the computed text, background and border colour of every visible element, before and after. It reports every element whose colour moved, with the distance. The expected result is the short list in section 3; anything else is a bug.
- **Pixel diff:** full-page screenshots before and after for the same set, with a difference threshold, so layout is confirmed unchanged and changed regions are shown to you.
- **Contrast:** `tokens.test.ts` already checks 82 pairs in both themes. I extend it with every foreground and background pairing the migration creates (for example `ok` on `ok-soft`, `bad` on `bad-soft`, `warn` on `warn-soft`).
- **Accessibility in the real browser:** axe on the pages above in both themes, added to the Playwright suites, which already run axe on the gallery and both shells.
- **Regression:** typecheck, lint, all web and API tests, production build with CSS size compared, and the existing smoke, gallery, authenticated and shell Playwright projects at all widths.
- **Silent failure guard:** once the aliases are removed, an old class would quietly produce no style. The absolute guard test and the computed-style diff both catch that.

## 6. Risks
- A mapped colour reads differently in a specific context (a badge that loses emphasis). Mitigation: the diff lists each, and I show before and after crops for anything beyond a small shift.
- Admin desks have the weakest test coverage, so they are migrated last and diffed on their real screens with seeded data.
- Contrast: green text moving from darker to lighter is the likeliest to approach the 4.5:1 limit on `ok-soft`. The test decides, and if it fails I would darken the semantic `ok` token (benefiting every use), not special-case a page.

## 7. Effort and boundaries
About 300 mechanical substitutions across 34 files, one test file, one snapshot script, and two small deletions in config. No API, schema, role, authentication, tracking, Render or production change, and no change to routes, labels or copy.

## 8. What I need from you
1. Approve the plan, or tell me what to change.
2. Decision 1: A (`ink`) or B (`body` token).
3. Decision 2: accept the small shifts in section 3, or require zero change.
