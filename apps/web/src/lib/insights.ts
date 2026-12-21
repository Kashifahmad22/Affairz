import { MIN_SCORED_ANSWERS, isWeak } from './nextAction';
import type { Progress } from './progress';

/**
 * Progress Insights: pure functions over the /practice/progress response (B5.1). Everything is worked out from counts,
 * never from the server's rounded accuracy, and no function produces wording: a screen chooses its own words.
 * "Today" is the response's own `today`, the student's calendar day.
 */

/** A rolling window is only compared when it holds at least this many saved answers, in both windows. */
export const MIN_WINDOW_ANSWERS = 10;
export const WINDOW_DAYS = 7;

export type Accuracy = { correct: number; wrong: number; scored: number; /** Whole percent, or null when nothing has been scored (never 0%). */ percent: number | null };
export const accuracyOf = (correct: number, wrong: number): Accuracy => {
  const scored = correct + wrong;
  return { correct, wrong, scored, percent: scored ? Math.round((correct * 100) / scored) : null };
};

export type AnswerCounts = { saved: number; counted: number; scored: number; correct: number; wrong: number; skipped: number; unscored: number; repeats: number; accuracy: Accuracy };
/** Saved answers include every retry; counted answers are the first answer (or first skip) to each question in each mode. */
export function answerCounts(progress: Pick<Progress, 'totals' | 'repeats'>): AnswerCounts {
  const { attempted, correct, wrong, skipped, unscored } = progress.totals;
  return { saved: attempted + progress.repeats, counted: attempted, scored: correct + wrong, correct, wrong, skipped, unscored, repeats: progress.repeats, accuracy: accuracyOf(correct, wrong) };
}

export type SubjectRow = { subject: string; accuracy: Accuracy; counted: number; skipped: number; unscored: number; /** 'judged' once it has MIN_SCORED_ANSWERS scored answers, else 'too-few'. */ status: 'judged' | 'too-few'; weak: boolean };
/**
 * Subjects for display. Judged subjects come first, weakest share first (compared by cross-multiplying, not rounded percents),
 * then subjects with too few answers by name, and "Unclassified" always last. A subject is weak by the same rule and constants
 * as Today's suggestion.
 */
export function subjectRows(bySubject: Progress['bySubject']): SubjectRow[] {
  const rows = bySubject.map((row): SubjectRow => {
    const accuracy = accuracyOf(row.correct, row.wrong);
    return { subject: row.subject, accuracy, counted: row.attempted, skipped: row.skipped, unscored: row.unscored, status: accuracy.scored >= MIN_SCORED_ANSWERS ? 'judged' : 'too-few', weak: isWeak(row) };
  });
  const rank = (row: SubjectRow) => (row.subject === 'Unclassified' ? 2 : row.status === 'judged' ? 0 : 1);
  return rows.sort((a, b) => rank(a) - rank(b)
    || (rank(a) === 0 ? a.accuracy.correct * b.accuracy.scored - b.accuracy.correct * a.accuracy.scored || b.accuracy.scored - a.accuracy.scored : 0)
    || a.subject.localeCompare(b.subject));
}

const DAY_MS = 86400000;
/** `date` moved by whole days; dates are plain YYYY-MM-DD calendar days so this never depends on a time zone. */
export const shiftDay = (date: string, offset: number) => new Date(Date.parse(`${date}T00:00:00Z`) + offset * DAY_MS).toISOString().slice(0, 10);

export type DayTotals = { answered: number; correct: number; /** Share of answered that were right, as a whole percent, or null with no answers. */ percent: number | null };
/** Saved non-skipped answers (retries included) from `from` to `to`, both inclusive. */
export function totalsBetween(days: Progress['days'], from: string, to: string): DayTotals {
  let answered = 0; let correct = 0;
  for (const day of days) if (day.date >= from && day.date <= to) { answered += day.answered; correct += day.correct; }
  return { answered, correct, percent: answered ? Math.round((correct * 100) / answered) : null };
}

/** How many of the last `span` days (ending today) have at least one saved answer. */
export const activeDays = (days: Progress['days'], today: string, span: number): number => {
  const from = shiftDay(today, -(span - 1));
  return days.filter((day) => day.date >= from && day.date <= today && day.answered > 0).length;
};

export type WeekComparison = { last: DayTotals; previous: DayTotals; /** True only when both windows have MIN_WINDOW_ANSWERS answers. */ comparable: boolean };
/** The last 7 days (today and the 6 before) against the 7 days before those. */
export function weekComparison(days: Progress['days'], today: string): WeekComparison {
  const last = totalsBetween(days, shiftDay(today, -(WINDOW_DAYS - 1)), today);
  const previous = totalsBetween(days, shiftDay(today, -(2 * WINDOW_DAYS - 1)), shiftDay(today, -WINDOW_DAYS));
  return { last, previous, comparable: last.answered >= MIN_WINDOW_ANSWERS && previous.answered >= MIN_WINDOW_ANSWERS };
}
