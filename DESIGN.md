# Affairz design language

Provisional (set 17 Dec 2026, no earlier design system existed). Change tokens in `apps/web/tailwind.config.js` and `apps/web/src/index.css`; do not hard-code colours in pages.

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

Type: Bricolage Grotesque for headings, Hind for body (it covers Hindi and English). Body 16px or larger, sentence case, no tracked capitals. Lines stay under 70 characters.

Shape: cards 14px radius, hairline border, no shadow. Controls 12px. Buttons and chips fully round. Touch targets at least 44px.

## Navigation
- Phones (under 768px): sticky top bar (logo, language, profile) and a bottom tab bar with Home, News, PYQs, Practice, Study. Patterns is reached from the home page and the PYQ page.
- 768px and up: sticky top bar with all six destinations; the bottom bar is hidden.

## Components (index.css)
`.card`, `.field`, `.btn`, `.btn-primary`, `.btn-ghost`, `.chip`; `OptionButton` for answer options.

## Rules
- Visible keyboard focus, skip link, reduced motion respected, safe-area padding under the tab bar.
- Light and dark follow the device (CSS variables in `index.css`; no manual switch).
- Motion is short and purposeful: a 240ms fade-up on each new screen, press feedback on buttons and cards, a pop on correct/wrong bubbles, shimmer skeletons while loading. Everything stops under reduced-motion.
- Cards: flat, hairline border only. Only cards that link (`.card-link`) get a shadow and lift 2px on hover. No eyebrow labels above page titles. The home page is uneven on purpose: one large Practice card beside two small ones.
- Scrolling: each new screen starts at the top, the header gains a shadow once the page scrolls, and long rows of buttons (admin sections) scroll sideways on phones (`.rail`) instead of wrapping.
