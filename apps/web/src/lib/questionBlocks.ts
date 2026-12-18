import { formatQuestion } from './questionText';

/**
 * Splits a question's text into the parts a student reads differently: the opening line, numbered statements,
 * an Assertion/Reason pair, or two lists to match. The text comes from printed papers (hard line breaks, two columns
 * read across) and from AI drafts (one line, or one item per line), so every reader here is forgiving and falls
 * back to the plain paragraph when a shape is not recognised.
 */
export type MatchRow = { left: { key: string; text: string }; right: { key: string; text: string } };
export type QuestionBlock =
  | { kind: 'stem'; text: string }
  | { kind: 'statements'; items: { key: string; text: string }[] }
  | { kind: 'ar'; assertion: string; reason: string }
  | { kind: 'match'; titles: [string, string]; subtitles: [string, string]; rows: MatchRow[] }
  | { kind: 'note'; text: string };

const INSTRUCTION = /^(?:select|choose|which|codes?\b|how many|identify|using the|answer|find out)/i;
const TAIL = /(?<=[.?:;!)])\s+(?=(?:Select|Choose|Which|Codes?\s*:|How many|Identify|Using the|Answer)\b)|\s+(?=Which (?:of the following|one of the following|among)\b|Select the (?:correct|right)\b)/;
const clean = (text: string) => text.replace(/\s+/g, ' ').trim();
const isCodeHeader = (line: string) => /^codes?\s*:?\s*$/i.test(line) || /^[A-E](?:\s+[A-E]){2,}$/.test(line);

function splitTail(text: string): [string, string] {
  const parts = text.split(TAIL);
  return parts.length > 1 ? [clean(parts[0]), clean(parts.slice(1).join(' '))] : [clean(text), ''];
}

/** "Assertion (A): ... Reason (R): ..." on any number of lines. */
function readAssertionReason(flat: string): QuestionBlock[] | null {
  const found = /^(.*?)\bAssertion\s*\(\s*A\s*\)\s*[:\-–]\s*(.+?)\s*\bReason\s*\(\s*R\s*\)\s*[:\-–]\s*(.+)$/is.exec(flat);
  if (!found) return null;
  const [, stem, assertion, restOfReason] = found;
  const [reason, tail] = splitTail(restOfReason);
  const blocks: QuestionBlock[] = [];
  if (clean(stem)) blocks.push({ kind: 'stem', text: formatQuestion(stem) });
  blocks.push({ kind: 'ar', assertion: clean(assertion), reason });
  const note = tail.replace(/\bCodes?\s*:?\s*(?:[A-E]\s*)*$/i, '').trim();
  if (note) blocks.push({ kind: 'note', text: note });
  return blocks;
}

/** Items numbered 1, 2, 3... in order, on separate lines or run together on one line. */
function readStatements(flat: string): QuestionBlock[] | null {
  const marks: { key: string; start: number; end: number }[] = [];
  let expected = 1; const re = /(^|\s)(\d{1,2})[.)]\s+(?=\S)/g; let m: RegExpExecArray | null;
  while ((m = re.exec(flat))) { if (Number(m[2]) === expected) { marks.push({ key: m[2], start: m.index + m[1].length, end: m.index + m[0].length }); expected += 1; } }
  if (marks.length < 2) return null;
  const blocks: QuestionBlock[] = [];
  const stem = clean(flat.slice(0, marks[0].start));
  if (stem) blocks.push({ kind: 'stem', text: formatQuestion(stem) });
  const items = marks.map((mark, index) => ({ key: mark.key, text: clean(flat.slice(mark.end, index + 1 < marks.length ? marks[index + 1].start : undefined)) }));
  const [last, tail] = splitTail(items[items.length - 1].text);
  items[items.length - 1].text = last;
  blocks.push({ kind: 'statements', items });
  const note = tail.replace(/\bCodes?\s*:?\s*(?:[A-E]\s*)*$/i, '').trim();
  if (note) blocks.push({ kind: 'note', text: note });
  return blocks;
}

const MARK = String.raw`(?:[A-Ea-e]|\d{1,2})`;
function itemsOf(text: string): { key: string; text: string }[] {
  const re = new RegExp(String.raw`(?:^|\s)(${MARK})[.)]\s+`, 'g'); const marks: { key: string; start: number; end: number }[] = []; let m: RegExpExecArray | null;
  while ((m = re.exec(text))) marks.push({ key: m[1], start: m.index + (m[0].length - m[0].trimStart().length), end: m.index + m[0].length });
  return marks.map((mark, index) => ({ key: mark.key, text: clean(text.slice(mark.end, index + 1 < marks.length ? marks[index + 1].start : undefined)) })).filter((item) => item.text);
}

/** "List-I  List-II" header with rows read across ("A. Scheme  1. 2021"), or "List-I: 1. ..." and "List-II: A. ..." on two lines. */
function readMatch(lines: string[]): QuestionBlock[] | null {
  const header = lines.findIndex((line) => /list\s*[-–]?\s*(?:i|1)\b\s*(?:\([^)]*\)?\s*)?list\s*[-–]?\s*(?:ii|2)\b/i.test(line));
  if (header >= 0) {
    const both = new RegExp(String.raw`^(${MARK})[.)]\s+(.+?)\s{2,}(${MARK})[.)]\s*(.*)$`);
    const single = new RegExp(String.raw`^([A-Ea-e])[.)]\s+(.+?)\s+(\d{1,2})[.)]\s+(.+)$`);
    const rowOf = (line: string) => both.exec(line) ?? single.exec(line);
    const groups = (text: string) => [...text.matchAll(/\(([^)]*)\)/g)].map((hit) => clean(hit[1]));
    let at = header + 1; const extra: string[] = [];
    while (at < lines.length && !rowOf(lines[at]) && !isCodeHeader(lines[at]) && extra.length < 3) { extra.push(lines[at]); at += 1; }
    const fromExtra = groups(extra.join(' ')); const fromHeader = groups(lines[header]);
    const subtitles: [string, string] = fromExtra.length >= 2 ? [fromExtra[0], fromExtra[1]] : fromHeader.length >= 2 ? [fromHeader[0], fromHeader[1]] : ['', ''];
    const rows: MatchRow[] = []; let stop = at;
    for (; stop < lines.length; stop += 1) {
      const line = lines[stop];
      if (isCodeHeader(line)) break;
      const hit = rowOf(line);
      if (hit) { rows.push({ left: { key: hit[1], text: clean(hit[2]) }, right: { key: hit[3], text: clean(hit[4]) } }); continue; }
      const last = rows[rows.length - 1];
      if (!last) return null;
      if (rows.length && INSTRUCTION.test(line) && /[.?:;]$/.test(last.right.text || last.left.text)) break;
      if (!last.right.text || last.left.text.length < last.right.text.length) last.right.text = clean(`${last.right.text} ${line}`); else last.left.text = clean(`${last.left.text} ${line}`);
    }
    if (rows.length < 2) return null;
    const stem = formatQuestion(lines.slice(0, header).join('\n'));
    const rest = lines.slice(stop).filter((line) => !isCodeHeader(line));
    const blocks: QuestionBlock[] = [];
    if (stem) blocks.push({ kind: 'stem', text: stem });
    blocks.push({ kind: 'match', titles: ['List-I', 'List-II'], subtitles, rows });
    const note = clean(rest.join(' ')); if (note) blocks.push({ kind: 'note', text: note });
    return blocks;
  }
  const one = lines.findIndex((line) => /^list\s*[-–]?\s*i\s*[:\-–]/i.test(line));
  const two = lines.findIndex((line) => /^list\s*[-–]?\s*ii\s*[:\-–]/i.test(line));
  if (one < 0 || two < 0) return null;
  const left = itemsOf(lines[one].replace(/^list\s*[-–]?\s*i\s*[:\-–]\s*/i, '')); const right = itemsOf(lines[two].replace(/^list\s*[-–]?\s*ii\s*[:\-–]\s*/i, ''));
  if (left.length < 2 || left.length !== right.length) return null;
  const stem = formatQuestion(lines.slice(0, Math.min(one, two)).join('\n'));
  const rest = lines.filter((_, index) => index > Math.max(one, two) && !isCodeHeader(lines[index]));
  const blocks: QuestionBlock[] = [];
  if (stem) blocks.push({ kind: 'stem', text: stem });
  blocks.push({ kind: 'match', titles: ['List-I', 'List-II'], subtitles: ['', ''], rows: left.map((item, index) => ({ left: item, right: right[index] })) });
  const note = clean(rest.join(' ')); if (note) blocks.push({ kind: 'note', text: note });
  return blocks;
}

export function parseQuestion(raw: string | null | undefined): QuestionBlock[] {
  const lines = (raw ?? '').replace(/\r/g, '').split('\n').map((line) => line.trim()).filter(Boolean);
  if (!lines.length) return [];
  const flat = clean(lines.join(' '));
  const match = /list\s*[-–]?\s*(?:ii|2)\b/i.test(flat) ? readMatch(lines) : null;
  if (match) return match;
  const ar = /assertion\s*\(\s*a\s*\)\s*[:\-–]/i.test(flat) ? readAssertionReason(flat) : null;
  if (ar) return ar;
  const statements = readStatements(flat.replace(/\s*\bCodes?\s*:\s*(?:[A-E]\s*)*$/i, ''));
  if (statements) return statements;
  return [{ kind: 'stem', text: formatQuestion(lines.filter((line) => !isCodeHeader(line)).join('\n')) }];
}
