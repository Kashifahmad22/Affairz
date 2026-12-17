import type { Mode, Outcome } from './scoring';
import { exactPointsFor, round, schemeOf } from './scoring';

export type AttemptRow = { id: string; createdAt: Date; mode: Mode; isCorrect: boolean | null; selectedOptionId: string | null; points: number; pyqQuestion: { id: string; questionEn: string; kind?: 'PYQ' | 'CA'; articleId?: string; subject: { nameEn: string } | null; paper: { year: number; marksPerQuestion?: number | null; negativeMarks?: number | null } } };

export const outcomeOf = (row: Pick<AttemptRow, 'isCorrect' | 'selectedOptionId'>): Outcome => (row.selectedOptionId === null ? 'skipped' : row.isCorrect === true ? 'correct' : row.isCorrect === false ? 'wrong' : 'unscored');

/** The student's calendar day (YYYY-MM-DD) for a moment, given their UTC offset in minutes (India is +330). */
export function dayOf(date: Date, offsetMinutes: number): string {
  return new Date(date.getTime() + offsetMinutes * 60000).toISOString().slice(0, 10);
}
const shift = (key: string, days: number) => new Date(Date.parse(`${key}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10);

/** Current streak counts back from today, or from yesterday while today has no answer yet, so it is not lost before the student studies. */
export function streakOf(days: Set<string>, today: string): { current: number; best: number; studiedToday: boolean } {
  let current = 0;
  for (let key = days.has(today) ? today : shift(today, -1); days.has(key); key = shift(key, -1)) current++;
  let best = 0;
  for (const day of days) { if (days.has(shift(day, -1))) continue; let length = 0; for (let key = day; days.has(key); key = shift(key, 1)) length++; best = Math.max(best, length); }
  return { current, best, studiedToday: days.has(today) };
}

type Tally = { attempted: number; correct: number; wrong: number; skipped: number; unscored: number; points: number };
const empty = (): Tally => ({ attempted: 0, correct: 0, wrong: 0, skipped: 0, unscored: 0, points: 0 });
const add = (tally: Tally, outcome: Outcome, points: number) => { tally.attempted++; tally[outcome]++; tally.points += points; };
const finish = (tally: Tally) => ({ ...tally, points: round(tally.points), accuracy: tally.correct + tally.wrong ? Math.round((tally.correct / (tally.correct + tally.wrong)) * 100) : 0 });

/**
 * Which attempts count. Like an exam, a question scores once per mode: the first time it was answered, or, if it was only
 * ever skipped, the first skip. Later tries stay in the history (and still keep the streak going) but add no marks and
 * do not change the right/wrong tallies. Marks are worked out from the paper's scheme now, not read from the number
 * stored when the answer was saved, so a corrected scheme applies to everything already answered.
 */
export function countedAttempts(rows: AttemptRow[]): Set<string> {
  const chosen = new Map<string, AttemptRow>();
  for (const row of [...rows].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id))) {
    const key = `${row.mode}:${row.pyqQuestion.id}`;
    const current = chosen.get(key);
    if (!current || (outcomeOf(current) === 'skipped' && outcomeOf(row) !== 'skipped')) chosen.set(key, row);
  }
  return new Set([...chosen.values()].map((row) => row.id));
}
export const marksOf = (row: AttemptRow) => exactPointsFor(row.mode, outcomeOf(row), schemeOf({ marksPerQuestion: row.pyqQuestion.paper.marksPerQuestion ?? null, negativeMarks: row.pyqQuestion.paper.negativeMarks ?? null }));

export function buildProgress(rows: AttemptRow[], offsetMinutes: number, now: Date = new Date()) {
  const total = empty(); const byMode = { PYQ: empty(), PRACTICE: empty() }; const subjects = new Map<string, Tally>(); const perDay = new Map<string, { answered: number; correct: number }>();
  const counted = countedAttempts(rows);
  for (const row of rows) {
    const outcome = outcomeOf(row);
    if (counted.has(row.id)) {
      const points = marksOf(row);
      add(total, outcome, points); add(byMode[row.mode], outcome, points);
      const subject = row.pyqQuestion.subject?.nameEn ?? 'Unclassified'; add(subjects.get(subject) ?? subjects.set(subject, empty()).get(subject)!, outcome, points);
    }
    if (outcome !== 'skipped') { const key = dayOf(row.createdAt, offsetMinutes); const day = perDay.get(key) ?? { answered: 0, correct: 0 }; day.answered++; if (outcome === 'correct') day.correct++; perDay.set(key, day); }
  }
  const today = dayOf(now, offsetMinutes);
  const oldest = shift(today, -371);
  return {
    totals: finish(total),
    repeats: rows.length - counted.size,
    pyq: finish(byMode.PYQ), practice: finish(byMode.PRACTICE),
    streak: streakOf(new Set(perDay.keys()), today),
    today,
    days: [...perDay.entries()].filter(([date]) => date >= oldest).sort(([a], [b]) => a.localeCompare(b)).map(([date, value]) => ({ date, ...value })),
    bySubject: [...subjects.entries()].map(([subject, tally]) => ({ subject, ...finish(tally) })).sort((a, b) => b.attempted - a.attempted),
    recent: [...rows].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).slice(0, 10).map((row) => ({ id: row.id, at: row.createdAt, mode: row.mode, outcome: outcomeOf(row), points: counted.has(row.id) ? round(marksOf(row)) : 0, counted: counted.has(row.id), question: { id: row.pyqQuestion.id, kind: row.pyqQuestion.kind ?? 'PYQ', articleId: row.pyqQuestion.articleId, text: row.pyqQuestion.questionEn.replace(/\s+/g, ' ').slice(0, 140), year: row.pyqQuestion.paper.year } })),
  };
}
