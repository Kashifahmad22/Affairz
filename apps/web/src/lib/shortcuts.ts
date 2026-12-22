export type ShortcutAction = { type: 'choose'; index: number } | { type: 'next' };
type KeyLike = { key: string; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean; repeat?: boolean; target?: object | null };

const FIELDS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);
const ACTIVATES_ON_ENTER = new Set(['BUTTON', 'A', 'SUMMARY']);

/**
 * Which action a key press means while answering questions: 1–4 or A–D choose that option, N or Enter moves on.
 * Never inside a form field or editable text, never with Ctrl, Cmd or Alt held, and never on key repeat. Enter on a focused button
 * or link is left to the browser (it already activates it), so one press never does two things.
 */
export function shortcutFor(event: KeyLike, optionCount: number): ShortcutAction | null {
  if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return null;
  const target = event.target as { tagName?: string; isContentEditable?: boolean } | null | undefined;
  const tag = target?.tagName?.toUpperCase();
  if (target?.isContentEditable || (tag && FIELDS.has(tag))) return null;
  const key = event.key;
  if (key === 'Enter') return tag && ACTIVATES_ON_ENTER.has(tag) ? null : { type: 'next' };
  if (key === 'n' || key === 'N') return { type: 'next' };
  const index = /^[1-9]$/.test(key) ? Number(key) - 1 : /^[a-dA-D]$/.test(key) ? key.toUpperCase().charCodeAt(0) - 65 : -1;
  return index >= 0 && index < Math.min(optionCount, 4) ? { type: 'choose', index } : null;
}

/** The line shown on screen next to the questions. */
export const SHORTCUT_HINT = 'Keyboard: press 1–4 or A–D to choose an answer, N or Enter for the next question.';
