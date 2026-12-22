# Affairz design language

Provisional (set 17 Dec 2026). Colour, theme, fonts and shared components are now documented in `docs/DESIGN_SYSTEM.md` (Phase A); tokens live in `apps/web/src/styles/tokens.css`. Do not hard-code colours in pages.

## Idea
Exam stationery. Aspirants live in answer sheets, so options are drawn as answer-sheet bubbles and the active state is a filled bubble. The interface stays quiet (paper, ink, hairlines); the colour comes from the pen blue action and the highlighter yellow mark.

## Tokens
| Token | Value | Use |
|---|---|---|
| ink | #0f1530 | text, hero panel |
| paper | #f3f4f9 | page ground |
| white | #ffffff | cards, fields |
| line | #dcdfec | hairlines on cards and fields |
| pen | #2338c8 | actions, links, active state |
| mark | #ffd93d | highlighter: hero action, soft tint behind chips |
| ok / bad | #0e8a5f / #c93a2e | correct / wrong answers |

Type: Bricolage Grotesque for headings, Source Sans 3 for body and interface, Hind for Devanagari only (Hindi in admin fields). Body 16px or larger, sentence case, no tracked capitals. Lines stay under 70 characters.

Shape: cards 14px radius, hairline border, no shadow. Controls 12px. Buttons and chips fully round. Touch targets at least 44px.

## Navigation
- Phones (under 768px): sticky top bar (logo, language, profile) and a bottom tab bar with Home, News, PYQs, Practice, Study. Patterns is reached from the home page and the PYQ page.
- 768px and up: sticky top bar with all six destinations; the bottom bar is hidden.

## Components (index.css)
`.card`, `.field`, `.btn`, `.btn-primary`, `.btn-ghost`, `.chip`; `OptionButton` for answer options.

## Rules
- Visible keyboard focus, skip link, reduced motion respected, safe-area padding under the tab bar.
- Light is the default for everyone and ignores the device setting. Dark is an explicit opt-in on the Profile page (tokens in `src/styles/tokens.css`; see `docs/DESIGN_SYSTEM.md`).
- Motion is short and purposeful: a 240ms fade-up on each new screen, press feedback on buttons and cards, a pop on correct/wrong bubbles, shimmer skeletons while loading. Everything stops under reduced-motion.
- Cards: flat, hairline border only. Only cards that link (`.card-link`) get a shadow and lift 2px on hover. No eyebrow labels above page titles. The home page is uneven on purpose: one large Practice card beside two small ones.
- Scrolling: each new screen starts at the top, the header gains a shadow once the page scrolls, and long rows of buttons (admin sections) scroll sideways on phones (`.rail`) instead of wrapping.

## Dark mode
Explicit opt-in from Profile (never follows the device). Three-step elevation: page `paper` (10 13 25), `surface` (21 27 51) for cards and fields, `raised` (32 40 74) for hover, chips and skeleton highlights. Hairlines use `line`; anything that must be seen as a control (field and ghost-button borders) uses `edge`, which is 3.9:1 on surface (light mode: same value as `line`, so light is unchanged). Tints that were `colour/10` are now solid tokens (`pen-soft`, `ok-soft`, `bad-soft`, `mark-soft`) so green, red and highlighter read clearly on dark (text on them is 5.5:1 or better). The activity heatmap uses `heat-0..4` tokens. Selection and scrollbar colours are tokens (`--sel`, `--scroll`). Pen blue lightens to 143 161 255 (7:1 on surface); the highlighter yellow is unchanged.

Filter dropdowns: every native `select.field` uses `appearance: none`, the surface background, `edge` border, ink text, 44px height, a chevron from the `--select-arrow` variable (a different SVG per scheme), a pen focus ring, and explicit background and colour on `option`/`optgroup`. `color-scheme` is set per theme so the opened list is dark in dark mode. Admin selects use the same `field` class.

## Back button
`components/BackButton.tsx`: a 44px pill with an inline SVG chevron and the word Back, top-left of every detail or sub screen (news article, PYQ, Solve, practice player and summary, Study, Login). It goes back in history when the student came from inside the app, otherwise to the logical parent route. `aria-label` names the destination ("Back to current affairs"). The in-page practice steps pass `onClick` instead of a route. Do not add small text "Back to..." links.

## Sound
`lib/sound.ts` plays a short chime (C5, E5, G5, sine then triangle, about 300 ms, peak gain 0.1) with the Web Audio API, only when an answer is revealed as correct. No audio files. The AudioContext is created and resumed on the first answer tap; nothing plays when the document is hidden, audio is missing, or the student turned sound off. The preference is `localStorage` key `affairz_sound` (default on) and is set with `SoundToggle` (aria-pressed, 44px) in the practice player and on the Profile page.

## News page (current affairs)
Order of controls follows how a new student thinks: search, then paper (segmented control: All / The Hindu / Indian Express / Magazines), then date (month select, a day strip once a month is chosen), then a collapsed "Topic filters" panel (subject, kind of news, how it may be asked; shows a count badge when any is active). Active filters appear as removable pen-soft chips with "Clear all". Control groups carry a short sentence-case label (13-14px, slate), not tracked capitals.
Feed: grouped under day headings ("Fri, 18 December 2026 - 20 articles") unless one day is chosen. Card = source chip (hidden when a paper is already chosen) + subject, headline, two-line summary, then "Asked as ..." and a pen-soft "N questions" pill. One edition header card (pen-soft top band with article and question counts, "Must know today" list, one primary button) appears when a paper and a day are chosen. The dashboard uses the cards only (`compact`), no controls. Empty states say what to change and offer "Clear all filters".

## Question layout
`components/QuestionBody.tsx` (parser in `lib/questionBlocks.ts`) draws every question the way the printed paper does, on PYQ detail, Solve, practice, the news page's practice questions and the Study quiz:
- Opening line: 18-20px medium, relaxed leading (it is the page heading on PYQ pages).
- Numbered statements (also chronology): one panel (chip background, hairline border), each statement behind a numbered bubble.
- Assertion and Reason: two stacked blocks, a pen left edge for Assertion (A) and a highlighter left edge for Reason (R), each with its label.
- Match the following: a real two-column table, List-I left and List-II right, with the column subtitle (for example "Scheme" / "Year of Launch"), a lettered or numbered bubble in every cell, one pair per row so the lists stay side by side on a phone too.
- Closing instruction ("Select the correct answer..."): muted text under the block; the "Codes: A B C D" header from printed papers is dropped because the options carry the codes.
Anything the parser does not recognise falls back to the cleaned-up paragraph. Options keep the answer-sheet bubbles (`OptionButton`).
