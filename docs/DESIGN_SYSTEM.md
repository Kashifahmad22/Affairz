# Affairz design system (Phase A foundation)

Status: Phase A1-A4 implemented on `claude/admiring-wozniak-19rjx7`. Not yet applied to existing pages (that is A5/A6 and Phase B, awaiting approval). Product plan: `docs/PRODUCT_EVOLUTION_PLAN.md`. The older page-level notes in `DESIGN.md` (repo root) still describe the screens; where they disagree with this file about colour, theme or fonts, this file wins.

## Principles
Exam stationery identity kept: ink, paper, pen blue for action, highlighter yellow for importance, answer-sheet bubbles. Light is the default. Status is never colour alone. Every interactive element is at least 44px on touch layouts and reachable and operable by keyboard.

## Where things live
| What | Where |
|---|---|
| Colour tokens (single source of truth) | `apps/web/src/styles/tokens.css` |
| Contrast test over those tokens, both themes | `apps/web/src/styles/tokens.test.ts` (reads the CSS file) |
| Self-hosted fonts and licences | `apps/web/src/styles/fonts.css`, `apps/web/src/assets/fonts/` |
| Theme logic (light default, dark opt-in) | `apps/web/src/lib/theme.ts` |
| Primitives | `apps/web/src/ui/` (import from `../ui`) |
| Dev-only gallery | `apps/web/gallery.html` -> `src/ui/gallery/` (`/gallery.html` under `pnpm --filter @affairz/web dev`) |
| DOM component tests | `*.dom.test.tsx` (happy-dom + Testing Library) |
| Real-browser gallery checks (axe, focus, overflow, themes) | `tests/e2e/gallery.spec.ts` |

## Colour tokens: two layers
1. **Primitives** `--p-*`: raw steps, identical in both themes. Never used in components.
2. **Semantic** `--c-*`: what a colour is for. This is the only layer components and Tailwind use. Names kept from the earlier system (`ink`, `paper`, `pen`, `mark`, `line`, `edge`, `ok`, `bad`, `surface`, `raised`) plus new ones: `muted`, `faint`, `pen-hover`, `warn`/`warn-soft`, `chip`, `overlay`, `on-hero`, `on-mark`.
The old Tailwind names (`slate-*`, `red-*`, `amber-*`, `green-*`, `emerald-*`) were retired in A6 and no longer exist; `legacyColours.test.ts` fails if one is used, because it would render unstyled. Use the semantic names: `muted`, `faint`, `ink`, `chip`, `line`, `edge`, `ok`, `bad`, `warn` and the `-soft` fills.

Rules: no hard-coded colours in components; a token is added to both themes or neither (a test checks this); a new text/background pair that carries meaning is added to `tokens.test.ts` with its WCAG minimum (4.5:1 text, 3:1 control borders, focus rings, icons).

### Border roles
`line` is decorative (card edges, dividers). `edge` is the border of anything you can operate (inputs, secondary buttons, switch track) and must reach 3:1 against its background (WCAG 1.4.11).

## Theme policy
Light for everyone, regardless of the device's light/dark setting. Dark is chosen explicitly on the Profile page and stored on that device (`localStorage` key `affairz_theme`, value `dark`; light removes the key). The retired value `system` is read as light. `index.html` applies a stored dark choice before first paint.

## Typography
**Final (decided 20 Dec 2026).** Body and interface: **Source Sans 3** (variable, weight 200-900). Display headings and the wordmark: **Bricolage Grotesque** (variable, optical size follows the rendered size). Devanagari only: **Hind** (400 and 700), used for Hindi in admin fields and never for English. Stacks (`tailwind.config.js`): `sans` = Source Sans 3, Source Sans 3 Fallback, Hind, system-ui; `display` = Bricolage Grotesque, Bricolage Grotesque Fallback, Source Sans 3, Hind, system-ui.

All fonts are self-hosted (SIL OFL 1.1, licence texts beside the files in `src/assets/fonts`); nothing is requested from Google. Latin and Latin-Extended ship for the English UI (Latin-Extended covers the rupee sign and loads only when a page uses such a character); Devanagari loads only when a page shows Hindi.

**Layout shift.** `fonts.css` defines metric-matched fallbacks (`Source Sans 3 Fallback`, `Bricolage Grotesque Fallback`): local Arial / Liberation Sans / Arimo scaled with `size-adjust` and given the real font's `ascent-override`, `descent-override` and `line-gap-override`, in a regular, a medium and a bold face. `size-adjust` was measured in Chromium on real sentences. The build also injects `<link rel="preload" as="font" crossorigin>` for the two Latin files (`apps/web/vite/fontPreload.ts`, unit-tested, build only), so first paint rarely uses the fallback at all. To change a font, update the `size-adjust` figures with the same measurement and the `fonts.test.ts` checks will tell you if a face or fallback is missing.

## Shells (A5)
Two reusable frames in `apps/web/src/shell/`. Neither changes a route, a label, a role or an API call.

**`StudentShell`** is the frame `Layout` always had, split from its data: skip link, sticky top bar (brand, top menu from 768px, an `actions` slot), the content column, and the phone bottom tabs. `Layout` now only supplies the destinations (`studentDestinations`, pinned by a test: Home, Current Affairs, PYQs, Practice, Study, plus Patterns in the top menu only) and the streak and profile actions. `width="wide"` gives dense screens a 88rem column; `Layout` uses it on `/admin`. Bottom tabs are named by the text they show ("News"), which fixes a WCAG 2.5.3 label-in-name failure axe found; the top menu still says "Current Affairs".

**`AdminShell`** is the navigation and layout foundation for the admin area. Props: `sections`, `active`, `onSelect`, `title`, optional `area`, `notice`, `idPrefix`, and the active section's screen as children. It is a WAI-ARIA vertical tablist with one tabpanel, so the existing desks stay mounted unchanged and the URL stays `/admin`. From 1024px the section list is a sticky sidebar. Below that it is a drawer opened by a Sections button: focus moves in, Tab is trapped, Esc, the scrim, the close button or choosing a section close it, focus returns to the button, and while it is open everything outside it (skip link, top bar, page content, bottom tabs) is inert and aria-hidden (`shell/inertOutside.ts`), restored exactly on close. Up/Down/Home/End move between sections. Breadcrumb (Admin / section) and the `h1` sit above the panel. `Admin.tsx` now passes its ten existing tabs to it, in the same order and with the same names; the desks themselves were not touched.

Not done on purpose (Phase C): grouped sidebar, top bar with environment badge and search, dense table pattern, route-per-section.

## Working agreement for dense files (A7)

A7 is a working rule, not a refactor pass. Nothing is reshaped on its own, and there is no line-count test; code review applies the rule.

- When a Phase B or C task modifies a file over 200 lines, or one with repeated blocks of 5 or more lines, split it as part of that task, in its own commit before the behavioural change.
- Split by responsibility (data hook, list, row, form), not by file size.
- Extract repeated utility combinations into `ui/` primitives or named constants, not new CSS classes.
- No reformat-only commits to files nobody is changing.

Known issue, to be fixed in C1: the admin "Create PYQ" form stretches to about 49,000 px tall at desktop width when the PYQ list is long (269 rows in the dev database). See `docs/A7_IMPLEMENTATION_PLAN.md` and the C1 acceptance criteria.

## Today home page and shared question card (B1)

- `components/PyqCard.tsx` is the one past-question list item (`strip` on Home, `list` on the PYQ page, `related` on articles) with `PyqChips` for its tags. Add new places by adding a variant, not another copy.
- `components/home/NextAction.tsx` shows one suggested step under the hero. The choice is made by `lib/nextAction.ts`, a pure function with fixed rules, first match wins: (1) a subject with at least 5 scored answers and strictly under 60% right (worked out from the counts, never from the rounded percentage; "Unclassified" is skipped); (2) the newest daily edition; (3) a first mixed set for a signed-in student who has answered nothing; (4) the pattern page. The reason text uses only numbers from the student's own progress. A failed or slow request falls through to the next rule; the block is never blank.
- The hero keeps its dark `hero` tokens and the A/B/C/D bubbles.

## Article page (B2)

- `pages/NewsDetail.tsx` only composes `components/article/*`: `ArticleHeader`, `WhyItMatters`, `SectionNav`, `KeyFacts`, `ConnectedPyqs`, `ArticlePractice`, `SourceLinks` (full text and original link). Order: brief, key facts, connected PYQs, practice, full text (only when the API sends it), source.
- **Why it matters** is built from the saved tags only (subjects, topics, kind of news, likely question styles, exams, number of connected past questions). A row with nothing to show is left out and the whole panel disappears for a bare article. No prose is written from nowhere (`lib/articleView.ts`, `whyRows`).
- **Connected PYQs** is one list: editor-mapped questions first (tagged "Mapped by an editor", with the editor's note), then tag matches, each question once (`mergeConnected`). It uses `PyqCard variant="related"`. No section and no empty heading when there are none.
- **Jump links** (`SectionNav`) list only the sections that exist, never change the page address, move keyboard focus to the section heading (`tabIndex={-1}`) and respect reduced motion. The bar is sticky under the top bar (`top-14 md:top-16`); sections use `scroll-mt-28` so a jumped-to heading is never hidden behind it.
- **Practice** is AI-drafted and says so. A signed-in answer goes to `/practice/ca-attempts` (counts toward progress and the streak); a visitor's answer goes to `/practice/ca-check` and is never saved. Options lock while a request is in flight and after an answer. A lost response is not simply resent: `lib/articlePractice.ts` first reads the student's recent attempts and, if the answer is already saved, only checks it (`answerOnce`, `retryAnswer`). Known limit: the API has no idempotency key, so this is a client-side guard, not a guarantee against two devices or a lost *and* delayed request.

## Practice and Solve results (B3)

- `pages/Practice.tsx` is a thin container; `components/practice/{PracticeSetup,Player,Summary,ResultBreakdown,ReviewPass}.tsx` hold the screens. `pages/Solve.tsx` plus `components/solve/SolveResult.tsx` do the same for exam-style solving. Both result screens read one model, `lib/resultSummary.ts` (`resultSummary`): counts, points, marks lost to wrong answers, accuracy (right out of right plus wrong), and accuracy by subject and by question style, weakest first. A question without a subject or style is left out of a breakdown; nothing is guessed. The numbers are computed from the same in-memory results that drive the live tally.
- **Modes are labelled:** Practice says "each right answer is 1 point and a wrong answer loses nothing"; Solve says "Solve mode: marked like the exam" and keeps the paper's scheme line (or the "No marking scheme set" wording).
- **Review mistakes** goes back over exactly the wrong and skipped questions of this set (AC3.3). **Review flagged** is a separate action for questions the student flagged ("Flag for review", client-side and per set) that are not already mistakes, so no question is offered in both; with nothing eligible the action is not shown (`lib/reviewSets.ts`). In both, the questions are already in memory and each is answered again through `PyqAnswer`, so the right option appears only in the reply to the new answer. A review answer is checked, never saved (`checkOnly` calls `/practice/check` or `/practice/ca-check`), so it cannot change points, streak or attempt history. A review ends with its own short summary and returns focus to the button that opened it.
- **Empty states:** ending a set before answering shows a message, not "0 / 0"; a set where everything was skipped says there is no accuracy to show.
- **Keyboard (`lib/shortcuts.ts`, `PyqAnswer shortcuts`):** 1–4 or A–D choose an option, N or Enter presses the button marked `data-next`. Never inside inputs, selects or editable text, never with Ctrl/Cmd/Alt, never on key repeat; Enter on a focused button or link is left to the browser. The keys are listed on screen and every action also works with Tab and Enter. After an answer, focus moves to the Next button; when a set ends, focus moves to the result heading.
- Result headings are the page's `h1` (`Set complete`, `Set ended`, `You have finished this set.`, `Review finished`).

## Revision: mistakes, saved items and saved facts (B4)

- **Where:** the Study page (`/study`, nav label "Study") has six tabs: Flashcards, Quiz, Notes, **My mistakes**, **Saved**, My progress (`?tab=mistakes|saved`). `pages/Study.tsx` only composes `components/study/*`. `RevisionOverview` sits above the tabs.
- **My mistakes** (`MistakesTab`, `MistakeRow`, `lib/mistakes.ts`) lists questions whose latest saved attempt was wrong or skipped, from `GET /practice/mistakes` (read-only, signed-in, newest first, cursor paged; the question is the same student-safe view as `/practice/session`, so no answer key, explanation or reviewer data). Filters (kind, outcome, subject) live in the URL. **Revise these (N)** asks the first ten again through `ReviewPass` (additive `onResult` prop). Revision answers are checked, never saved (`checkOnly`), so they cannot change points, streak or history. A right answer hides the question **on this device only** (`affairz_revised_mistakes`, a time per question); a newer saved attempt in Practice or Solve brings it back if it is still a mistake. The page says "Cleared items are remembered on this device." A very long history is capped; the API reports `truncated` only when an older row is confirmed to exist, and the tab then says very old mistakes may not be listed.
- **Saved** (`SavedTab`) lists saved articles and past questions with a Remove button named after the item; removal is announced and focus moves to the section heading. **`lib/useBookmarks.ts` is the one place** for the saved list, the saved check, save and unsave (a repeated save, 409, and removing something already gone, 404, count as done). It keeps the cache key `['bookmarks']` and the raw `{ data: { news, pyqs } }` result, because `Profile.tsx` (deliberately left as it was) reads the same cache entry with its own code. Article and question pages use `SaveToggle`: the button reads "Save article" / "Save PYQ", then "Saved"; pressing "Saved" removes it (a hidden hint says so); the result is announced and a failure shows an alert.
- **Saved facts** (`lib/savedFacts.ts`, `KeyFacts`, `Flashcards`): each key fact has an **Add to revision** toggle (`aria-pressed`). Facts are kept on this device (`affairz_saved_facts`, newest first, at most 500) with a text snapshot. Flashcards has an **All facts / Saved facts** switch; the saved deck shows the stored text, shares the known/again marks (same card id, `articleId:index`), notes when the live article's fact has changed, and works without the article request. A full list or blocked storage shows a message, never a silent failure.
- **Overview** (`RevisionOverview`) shows up to three counts: mistakes to revise, saved items, facts in revision. A count appears only when its request succeeded or it comes from this device; with more than one page of mistakes the server total is shown (it cannot know what was cleared on this device); hidden for visitors.
- **Known limits:** cleared mistakes and saved facts do not follow the student to another device (no schema change in B4); the revision pass is not spaced repetition.

## Progress insights (B5)

- **Where:** Study → **My progress** (`?tab=progress`, no new route). `components/study/ProgressTab.tsx` composes `components/progress/*` (account figures from saved answers) above the existing flashcard progress, which is now headed **Flashcards (this device only)**. Profile is unchanged.
- **One rule: account figures and device figures are never mixed.** Account figures come only from `GET /practice/progress` (answers saved to the account). Flashcard marks, study days and saved facts stay on the device. The streak line (`Streak.tsx`) shows the account streak when signed in (a plain "Loading your streak…" while it loads, nothing if it fails, never device data) and, for a visitor only, a device streak labelled "on this device".
- **Figures (`lib/insights.ts`, pure, from counts, no wording):** *answers saved* = counted + retries; *counted* = the first answer to each question, per mode; *scored* = counted answers that were right or wrong. Accuracy is always shown with its counts ("17 of 24 scored answers right (71%)") and is "No scored answers yet", never 0%, when nothing is scored. Skipped and without-an-answer-key answers are listed apart and never in a percentage.
- **Subjects:** a subject is judged only from 5 scored answers (`MIN_SCORED_ANSWERS`, shared with Today); below that it says "Too few answers to judge". "Needs practice" uses Today's weak rule (`isWeak`, under 60%); **Unclassified** is last and never gets advice. Judged subjects are ordered weakest first by comparing counts. Bars are decoration (`aria-hidden`); the figures are text.
- **Attribution (D3):** a current-affairs answer counts toward its article's alphabetically first subject name (case-insensitive, ties by id), `primarySubject` in `apps/api/.../attemptRows.ts`. The practice session still labels a question with the article's first stored tag, so the subject a question is shown under can differ from the one its answer counts toward. This inconsistency was closed in B6.3: the session, mistakes and every article response now follow the same rule (see Hardening and accessibility, B6).
- **Last 7 days against the 7 days before:** shown only when both rolling windows have at least 10 saved answers; counts side by side, no arrow, colour or improvement/decline wording, and a note that retries are included. Otherwise "Not enough answers in one of the two weeks to compare".
- **Next:** up to two links from existing rules: practise the weakest subject (`practiceSubjectPath`, same as Today) and open mistakes (`openMistakeCount`, same as the revision strip). A line appears only when its data loaded.
- **States:** signed out (sign-in card, flashcards still shown), loading, error with Try again (flashcards still shown), no answers (a message and a Practice link, no zeros), success.
- **Accessibility:** the Study tabs are a WAI-ARIA tablist (`StudyTabList`): roving tabindex, Left/Right/Home/End move focus, Enter or Space selects (manual activation, so passing over a tab starts no requests), one `tabpanel` for the active tab, `aria-controls` only on the selected tab. The flashcard button takes its name from its visible text and a hidden status announces only "Fact shown." / "Question shown.". The Login tablist uses the same component since B6.2 (see B6).
- **Not tracked:** time spent, articles read, flashcard history and Study quiz answers. Questions-by-style performance was deferred (it needs additive API fields). The history is now read in full up to a safety ceiling and says so when the ceiling is reached (B6.4).

## Hardening and accessibility (B6)

Everything here was added without changing a route, a navigation label, the Prisma schema, authentication or any existing response field. `pages/Profile.tsx` is untouched (empty diff against `440d6a2`).

### Tabs: one component, manual activation (B6.2)

- `components/TabList.tsx` is the one WAI-ARIA tablist. Study uses it through `StudyTabList` and Login uses it directly. Do not write a third tablist; extend this one.
- **Keyboard:** only the selected tab is a Tab stop (roving `tabindex`). Left and Right move focus with wrapping, Home and End jump to the first and last tab, and **Enter or Space selects**. This is manual activation: moving focus over a tab changes nothing and starts no request.
- **Panels:** `controls` says how the tabs point at the panel. Study renders only the active panel, so `aria-controls` is on the selected tab only (`controls="selected"`). Login keeps one `tabpanel` always present around the form, so both tabs point at it (`controls="all"`) and the panel is labelled by the selected tab. Every tab has an id.
- **Login specifics:** the tabs are "Sign in" and "Create account" in a list labelled "Account". `/signup` opens on Create account with that tab as the Tab stop. Switching tab clears the form error. Routes, copy, look, the in-form switch and the sign-in and sign-up behaviour did not change.
- **Required of any tab list:** a name for the list (`aria-label`), a visible focus ring, no change of content until the tab is activated, no `aria-controls` that points at an element that is not rendered, and no reliance on colour alone for the selected state.
- Covered by DOM tests (which failed before the change) and `tests/e2e/login.spec.ts` at 375, 768 and 1440 wide with axe, in both modes (the `login-mobile`, `login-tablet` and `login-desktop` projects).

### One subject for a current-affairs answer (B6.3)

- **The rule** lives in one place, `apps/api/src/lib/subjectAttribution.ts`: an article with several subject tags counts toward the **alphabetically first subject name, case-insensitive, ties by the smaller subject id**. The same answer always lands under the same subject whatever order the tags were stored or returned in. An article with no tags has none.
- **What follows the rule:** Progress (`primarySubject`), the subject shown on practice-set questions, and the subject shown on mistake rows. The news list, Study, article and saved-article responses **list an article's `subjects` in the same order** (`withOrderedSubjects`), so any client that takes the first one agrees. Only the value of `subject` and the order of the `subjects` array changed; the set of tags, fields, filters and visibility did not.
- **Never reorder on the client.** Take the first subject the API returns. A test checks that the subject shown for a question matches the subject its answer is counted under, end to end.
- **Question list order:** `GET /practice/questions` now has a stable order (newest paper, then question number with unnumbered last, then id), the same as `/practice/next`, so paging no longer repeats or skips a question.

### Full progress history and its ceiling (B6.4)

- `GET /practice/progress` reads the whole attempt history instead of only the newest 20,000 rows per table. `attemptBatches.ts` pages through it by (`createdAt`, `id`) in batches of 5,000, looks each question up once, and stops at a safety ceiling of **500,000 rows per table** (`ATTEMPT_ROW_CEILING` in `attemptRows.ts`). Below the ceiling the rows and figures are the same as before, with a stable id tie-break on equal times. This fixed an older answer silently falling off the end, which made a later retry start to count as the first answer.
- **`truncated: true`** is added to the response only when the ceiling cut the history short. Every other response is unchanged; the field is optional and absent otherwise. The Progress tab then shows one warning line (`data-testid="progress-truncated"`) saying the figures use only the newest answers and may differ from the full history, and nothing otherwise.
- The mistakes endpoint keeps its own, separate cap and its own `truncated` flag; its note is "Your history is long, so very old mistakes may not be listed."
- Do not raise the ceiling or change the batch size without re-running the batch-boundary tests (batches that end between rows with the same time, an exact ceiling, a lowered ceiling).

### Flashcard flip (accessibility)

- The card is **one button**. Its accessible name is its visible text, so a screen reader hears the card as shown and not a separate "Flip card" label. Enter or Space turns it.
- A visually hidden status (`role="status"`, `sr-only`) announces only **"Fact shown."** or **"Question shown."** after a flip, so the fact text is spoken once, by the card, and not a second time by the status.
- Keep both properties when restyling the card: the name must stay the visible text, and the status must never repeat the card's content.

### Manual screen-reader checks

- `docs/ACCESSIBILITY_MANUAL_QA.md` is the checklist for the flashcard flip, the Study tabs and the Login tabs, with the readers and browsers to use. **Every row is `NOT RUN`.** No screen reader has been run against these screens, so nothing here is screen-reader verified. The automated tests (DOM tests, Playwright keyboard flows and axe) prove the markup and the keyboard behaviour, not what a reader speaks.
- Reports must not say "screen-reader verified" unless a named reader and version were run and the row says `PASS`. A failed row is documented and approved before any fix.

## Shape
Radius: controls 8px (`rounded-control`), cards 14px (`rounded-card`, unchanged), chips and switches fully round. Cards are border-first with no shadow; shadow only on floating layers. Existing pages still use 12px fields and pill buttons until A6.

## Primitives (`src/ui`)
| Component | Notes |
|---|---|
| `Button`, `buttonClasses` | primary / secondary / quiet / danger; sm 36 (dense desktop only), md 44, lg 48; `loading` disables, sets `aria-busy`, keeps width; `type="button"` by default; `buttonClasses` styles a Link or anchor the same way |
| `FormField` | joins label, hint, error and the control: `for`/`id`, `aria-describedby`, `aria-invalid`, error announced (`role="alert"`) |
| `Input`, `Textarea`, `Select` | 44px, 16px text (no iOS zoom), 3:1 border, native select with theme-aware chevron |
| `Checkbox` | native input, 44px hit area, optional description |
| `Switch` | `role="switch"`, immediate effect; Space and Enter; state in `aria-checked` and thumb position |
| `Badge`, `Alert`, `EmptyState`, `Card` | status uses icon plus words; danger alerts interrupt, others are polite |
| `Tabs` | WAI-ARIA, automatic activation, arrows / Home / End, roving tabindex, Tab enters the panel |
| `Dialog` | modal in a portal: focus moves in and is trapped, Esc closes, page behind inert and scroll-locked, focus returns to the opener; `alertdialog` for questions that need an answer |

Not built yet (deliberately, quality over count): Table, Toast, Tooltip, Menu/Popover, SegmentedControl, Pagination, Breadcrumb, PageHeader, StatCard, Stepper. They arrive with the screens that need them (A5/Phase C).

## Using it
```tsx
import { Button, FormField, Input } from '../ui';
<FormField label="Email" hint="We never share it" error={error} required>
  {(control) => <Input type="email" {...control} />}
</FormField>
<Button loading={saving} onClick={save}>Save</Button>
```
Existing `components/Field.tsx`, `.btn`, `.field` and `.card` classes keep working and are migrated page by page later.

## Phase A findings fixed in the tokens (measured, light theme)
| Pair | Before | After |
|---|---|---|
| Control border on white (`edge`) | 1.33:1 | 3.95:1 (3.60:1 on paper) |
| Success text (`ok`) on white / on its soft fill | 4.36 / 3.83 | 5.35 / 4.70 |
| Danger text (`bad`) on its soft fill | 4.39 | 4.98 |
| Hint text (`faint`, was slate-500) on paper | 4.33 | 4.84 (5.31 on white) |
| Dark theme: text on the highlighter | 1.17 | 13.0 (new `on-mark`, used in Patterns) |
These make some existing outlines (fields, ghost buttons) visibly darker in light mode and success/danger text slightly deeper. That is intentional.
