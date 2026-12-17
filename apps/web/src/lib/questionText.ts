/**
 * Past-paper text keeps the hard line breaks of the printed page, even mid-sentence
 * ("labelled as⏎Assertion (A) and…"). This puts the real structure back: a line break stays
 * where a new statement, list item or instruction begins, and wrapped lines are joined.
 */
const ENDS_SENTENCE = /[.?:;!)]\s*$/;
const STARTS_ITEM = /^(?:\d{1,2}|[A-Ea-e]|[ivxIVX]{1,4})[.)]\s+\S|^\(\s*(?:\d{1,2}|[A-Ea-e]|[ivx]{1,4})\s*\)\s+\S/;
const STARTS_BLOCK = /^(?:Select|Codes?|List[\s-]|Choose|Statement|Assertion|Reason)\b/i;

export function formatQuestion(text: string | null | undefined): string {
  const lines = (text ?? '').replace(/\r/g, '').split('\n').map((line) => line.trim()).filter(Boolean);
  const out: string[] = [];
  for (const line of lines) {
    const previous = out[out.length - 1];
    const startsNew = previous === undefined || STARTS_ITEM.test(line) || (ENDS_SENTENCE.test(previous) && (/^[A-Z0-9(]/.test(line) || STARTS_BLOCK.test(line)));
    if (startsNew) out.push(line); else out[out.length - 1] = `${previous} ${line}`;
  }
  return out.join('\n');
}

/** For short pieces such as answer options: all wrapped lines become one line. */
export const oneLine = (text: string | null | undefined): string => (text ?? '').replace(/\s*\n\s*/g, ' ').trim();
