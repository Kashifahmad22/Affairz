# Manual screen-reader checklist

**Status: no screen reader has been run against any of this.** Every result row below is `NOT RUN` until a person runs it with the named product and records what they heard. Automated tests (listed at the end) prove the markup, not the speech, and are not screen-reader verification.

## Rules for using this document

- A row is `PASS` only when a person ran it with the named screen reader and browser, and what was spoken matches the expected result. The tester writes the date, product, version and what was actually spoken.
- `FAIL` means the speech or focus differed from the expected result. Write exactly what happened. A failure is carried into a follow-up fix with its own test and approval; it is never edited out of this table.
- `BLOCKED` means the reader or device was not available. `NOT RUN` is the starting state. Neither counts as a pass.
- Reports (including release or phase notes) must not say "screen-reader verified" unless a named reader and version were run and the row says `PASS`. Say which readers were run and which were not.
- Do not use real student data. The checks below work signed out; for the Progress tab use a throwaway local account.

## Environments

Run at least one Windows reader and one Apple reader. A tester chooses what they can run; record the exact versions.

| Id | Reader | Browser | Platform |
|---|---|---|---|
| E1 | NVDA | Firefox | Windows |
| E2 | NVDA | Chrome | Windows |
| E3 | JAWS | Chrome | Windows (if licensed) |
| E4 | VoiceOver | Safari | macOS |
| E5 | VoiceOver | Safari | iPhone (touch: swipe and double-tap) |
| E6 | TalkBack | Chrome | Android (optional) |

## Before you start

1. Open the app (the local development address, or a staging copy the owner provides; never production data).
2. Turn the reader on, use its default settings, and restart the browser once so the page is read fresh.
3. Note the reader's speech setting (the default is fine) and whether it is in browse or focus mode when a step asks for it.
4. Keep the reader's speech viewer or log open if it has one; copy the spoken text into the results table.

## Procedure A: flashcard flip (`/study`, Flashcards tab)

Use a deck with at least two cards. Signed out is enough.

| Step | Do | Expected |
|---|---|---|
| A1 | Reach the card with the reader's own navigation (browse or virtual cursor), then with Tab. | One button. Its name is the card text as shown, for example "What do you remember about… {headline} Tap to reveal". The words "Flip card" are not spoken. |
| A2 | Activate it with Enter. Undo with a second Enter, then try Space. | After the first activation the reader says "Fact shown." once. The card now reads "Fact …" with the fact text. The fact text is not announced a second time by the status message. |
| A3 | Activate again. | "Question shown." once. |
| A4 | Flip five times quickly. | Each flip announces its own message; nothing is left queued after the last one, and no stale message is spoken afterwards. |
| A5 | After a flip, wait two seconds and move the virtual cursor past the card. | No leftover hidden text is read (the status is emptied about 1.5 seconds after each flip). |
| A6 | On the fact side, choose "I know this" or "Practise again". | The next card is reachable and named correctly. The old card is not announced again. |
| A7 | Note whether the reader also re-reads the button because its text changed when you flipped. | Record what you heard. Either re-reading the button once or only the status message is acceptable. Hearing the fact text twice in a row is a `FAIL`. |

## Procedure B: Study tabs (`/study`)

| Step | Do | Expected |
|---|---|---|
| B1 | Tab into the tab row. | Focus lands on the selected tab only. The reader says the group name "Study sections", the tab name (Flashcards), "tab", "selected", and a position such as "1 of 6". Exact wording varies by reader. |
| B2 | Press Right Arrow. | Focus moves to the next tab and the reader says it is not selected. The content below does not change and the address does not change (manual activation). Left Arrow, Home and End behave the same, and the ends wrap round. |
| B3 | Press Enter on a focused tab. Repeat with Space on another. | The tab is announced as selected, the content below changes, and the address gains `?tab=`. |
| B4 | Press Tab, then Shift+Tab. | Tab leaves the tab row and enters the panel's first control. Shift+Tab returns to the selected tab. |
| B5 | In browse mode (NVDA, JAWS), reach a tab and press the arrows. | The reader switches to focus or forms mode so the arrows reach the page, or the arrows still move between tabs. If the reader keeps scrolling the page instead, record that exactly as a `FAIL` for that reader. |
| B6 | Open My progress and read the page from the top. | Headings in order (Study, then the section headings). Each subject row reads its counts as words and numbers. The bars are not announced. Stop the local API to see the error: "Could not load your progress. Please try again." is announced as an alert. |

## Procedure C: Login tabs (`/login` and `/signup`)

| Step | Do | Expected |
|---|---|---|
| C1 | Tab to the tab row on `/login`. | "Account", "Sign in", "tab", "selected", "1 of 2" (wording varies). Create account is not a separate Tab stop. |
| C2 | Press Right Arrow, then Home, End and Left Arrow. | Focus moves with wrapping and the reader names each tab as not selected. The form below does not change. |
| C3 | Press Enter on Create account (then Space on Sign in). | The tab becomes selected and the heading changes to "Create your account" (and back). The form region is announced as belonging to the selected tab. |
| C4 | Type an email, switch the tab by keyboard, and check the field. | The typed email is still there. |
| C5 | Submit with a wrong password. | The error is announced as an alert. |
| C6 | Open `/signup` directly. | The Create account tab is the selected one and the only Tab stop in the tab row. |

## Results log

Add a row for every run. Do not delete failed or blocked rows. One row per procedure and environment is enough; copy the exact words spoken for any step that differed.

| Date | Tester | Env | Reader and version | Browser and version | Procedure | Result | What was spoken (verbatim, for any difference) | Notes |
|---|---|---|---|---|---|---|---|---|
| | | E1 | | | A | NOT RUN | | |
| | | E1 | | | B | NOT RUN | | |
| | | E1 | | | C | NOT RUN | | |
| | | E2 | | | A | NOT RUN | | |
| | | E2 | | | B | NOT RUN | | |
| | | E2 | | | C | NOT RUN | | |
| | | E3 | | | A | NOT RUN | | |
| | | E3 | | | B | NOT RUN | | |
| | | E3 | | | C | NOT RUN | | |
| | | E4 | | | A | NOT RUN | | |
| | | E4 | | | B | NOT RUN | | |
| | | E4 | | | C | NOT RUN | | |
| | | E5 | | | A | NOT RUN | | |
| | | E5 | | | B | NOT RUN | | |
| | | E5 | | | C | NOT RUN | | |
| | | E6 | | | A | NOT RUN | | |
| | | E6 | | | B | NOT RUN | | |
| | | E6 | | | C | NOT RUN | | |

## If a row fails

Likely directions, to be decided and approved case by case, each as its own change with its own test:

- **Flip announcement missing or repeated:** keep the status text in the page until the next flip instead of clearing it after 1.5 seconds, or move to a polite live region that is always present and updated in place.
- **Tabs not reachable with the arrows in browse mode:** check that focus mode is entered on the tab; if not, try `aria-orientation="horizontal"` on the tablist, or an automatic-activation variant (selecting on arrow) for that reader only after weighing the effect on the panel's requests.
- **Panel not announced with the tab:** check the `aria-labelledby` and `aria-controls` targets exist in the page at that moment.

## Automated evidence (not screen-reader verification)

These prove the markup and keyboard behaviour in a browser engine and in a DOM test. They do not prove what any screen reader says.

- `apps/web/src/components/study/FlashcardAnnouncement.dom.test.tsx`: card name comes from visible text; the hidden status says only "Fact shown." or "Question shown." and is emptied after 1.5 seconds.
- `apps/web/src/pages/StudyTabs.dom.test.tsx`: roving tabindex, arrows, Home and End, manual activation, one labelled tabpanel.
- `apps/web/src/pages/Login.dom.test.tsx`: the same for the Login tabs, plus axe.
- `tests/e2e/revise.spec.ts`, `tests/e2e/progress.spec.ts`, `tests/e2e/login.spec.ts`: keyboard paths and axe in a real Chromium at phone, tablet and desktop sizes.
