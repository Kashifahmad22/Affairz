import { summarize } from './practiceSession';

type Outcome = 'correct' | 'wrong' | 'skipped' | 'unscored';
/** What the result screens need to know about one answered or skipped question. */
export type ResultLike = { outcome: Outcome; points: number; subject?: string | null; format?: string | null };
export type GroupRow = { name: string; right: number; wrong: number; skipped: number; accuracy: number };

const round = (value: number) => Math.round(value * 1e6) / 1e6;

function group(results: ResultLike[], key: (result: ResultLike) => string | null | undefined): GroupRow[] {
  const rows = new Map<string, GroupRow>();
  for (const result of results) {
    const name = key(result);
    if (!name || result.outcome === 'unscored') continue;
    const row = rows.get(name) ?? { name, right: 0, wrong: 0, skipped: 0, accuracy: 0 };
    if (result.outcome === 'correct') row.right += 1; else if (result.outcome === 'wrong') row.wrong += 1; else row.skipped += 1;
    rows.set(name, row);
  }
  for (const row of rows.values()) row.accuracy = row.right + row.wrong ? Math.round((row.right / (row.right + row.wrong)) * 100) : 0;
  // Weakest first; a group with no scored answer goes last. Ties break on more wrong answers, then name.
  return [...rows.values()].sort((a, b) => Number(a.right + a.wrong === 0) - Number(b.right + b.wrong === 0) || a.accuracy - b.accuracy || b.wrong - a.wrong || a.name.localeCompare(b.name));
}

/**
 * The numbers behind a result screen, from the results of one set held in memory: the counts and points of `summarize`, the marks lost
 * to wrong answers (only the negative points; always 0 in practice, where nothing is lost) and accuracy by subject and by question style.
 * A question without a subject or style is left out of that breakdown; nothing is guessed.
 */
export function resultSummary(results: ResultLike[]) {
  return {
    ...summarize(results),
    marksLost: round(results.reduce((sum, result) => sum + (result.points < 0 ? -result.points : 0), 0)),
    /** Answers that count toward accuracy (right plus wrong). 0 means there is no score to show. */
    scored: results.filter((result) => result.outcome === 'correct' || result.outcome === 'wrong').length,
    bySubject: group(results, (result) => result.subject),
    byFormat: group(results, (result) => result.format),
  };
}
export type ResultSummary = ReturnType<typeof resultSummary>;
