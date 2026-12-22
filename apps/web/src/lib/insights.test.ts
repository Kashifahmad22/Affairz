import { describe, expect, it } from 'vitest';
import { MIN_WINDOW_ANSWERS, accuracyOf, activeDays, answerCounts, shiftDay, subjectRows, totalsBetween, weekComparison } from './insights';
import { weakestSubject } from './nextAction';
import type { Progress } from './progress';

const tally = (subject: string, correct: number, wrong: number, over: Partial<Progress['bySubject'][number]> = {}) => ({ subject, attempted: correct + wrong, correct, wrong, skipped: 0, unscored: 0, points: 0, accuracy: 0, ...over });
const day = (date: string, answered: number, correct = 0) => ({ date, answered, correct });

describe('accuracyOf', () => {
  it('is worked out from counts and is null, never 0%, when nothing is scored', () => {
    expect(accuracyOf(7, 3)).toEqual({ correct: 7, wrong: 3, scored: 10, percent: 70 });
    expect(accuracyOf(0, 0).percent).toBeNull(); expect(accuracyOf(0, 4).percent).toBe(0);
    expect(accuracyOf(2, 1).percent).toBe(67); expect(accuracyOf(1, 2).percent).toBe(33);
  });
});

describe('answerCounts', () => {
  it('separates saved answers (with retries) from counted and scored ones', () => {
    const totals = { attempted: 12, correct: 6, wrong: 3, skipped: 2, unscored: 1, points: 0, accuracy: 67 };
    expect(answerCounts({ totals, repeats: 5 })).toEqual({ saved: 17, counted: 12, scored: 9, correct: 6, wrong: 3, skipped: 2, unscored: 1, repeats: 5, accuracy: { correct: 6, wrong: 3, scored: 9, percent: 67 } });
  });
  it('has no percent for a student with only skipped or unmarked answers', () => {
    expect(answerCounts({ totals: { attempted: 3, correct: 0, wrong: 0, skipped: 2, unscored: 1, points: 0, accuracy: 0 }, repeats: 0 }).accuracy.percent).toBeNull();
  });
});

describe('subjectRows', () => {
  const rows = [tally('Unclassified', 1, 9), tally('Polity', 3, 2), tally('Economy', 4, 1), tally('History', 1, 1), tally('Geography', 9, 1), tally('Art', 3, 7)];
  it('judges a subject only from 5 scored answers and marks the weak ones by the same rule as Today', () => {
    const byName = Object.fromEntries(subjectRows(rows).map((r) => [r.subject, r]));
    expect(byName.History).toMatchObject({ status: 'too-few', weak: false });
    expect(byName.Polity).toMatchObject({ status: 'judged', weak: false });          // 3 of 5 is exactly 60%: not weak
    expect(byName.Art).toMatchObject({ status: 'judged', weak: true });
    expect(subjectRows(rows).filter((r) => r.weak && r.subject !== 'Unclassified').map((r) => r.subject)).toEqual(['Art']);
    expect(weakestSubject(rows)?.subject).toBe('Art');                                // consistent with the home suggestion
  });
  it('orders judged subjects weakest first, then too-few by name, with Unclassified last even when weak', () => {
    expect(subjectRows(rows).map((r) => r.subject)).toEqual(['Art', 'Polity', 'Economy', 'Geography', 'History', 'Unclassified']);
  });
  it('compares shares by counts, not rounded percents, and breaks ties by more answers then name', () => {
    const ordered = subjectRows([tally('B', 2, 3), tally('A', 4, 6), tally('C', 40, 60), tally('Zed', 59, 41)]);
    expect(ordered.map((r) => r.subject)).toEqual(['C', 'A', 'B', 'Zed']);
  });
  it('carries skipped and unmarked counts without folding them into accuracy', () => {
    expect(subjectRows([tally('Law', 3, 2, { attempted: 9, skipped: 3, unscored: 1 })])[0]).toMatchObject({ counted: 9, skipped: 3, unscored: 1, accuracy: { scored: 5, percent: 60 } });
  });
  it('returns an empty list for no subjects', () => { expect(subjectRows([])).toEqual([]); });
});

describe('day windows', () => {
  it('shifts calendar days across month, year and leap boundaries', () => {
    expect(shiftDay('2026-12-21', -6)).toBe('2026-12-15'); expect(shiftDay('2027-01-02', -6)).toBe('2026-12-27');
    expect(shiftDay('2028-03-01', -1)).toBe('2028-02-29'); expect(shiftDay('2026-12-31', 1)).toBe('2027-01-01');
  });
  it('sums inclusive windows and ignores days outside them', () => {
    const days = [day('2026-12-14', 9, 9), day('2026-12-15', 2, 1), day('2026-12-21', 3, 3), day('2026-12-22', 50, 50)];
    expect(totalsBetween(days, '2026-12-15', '2026-12-21')).toEqual({ answered: 5, correct: 4, percent: 80 });
    expect(totalsBetween([], '2026-12-15', '2026-12-21')).toEqual({ answered: 0, correct: 0, percent: null });
  });
  it('counts active days over 7 and 30 days, today included, across a year boundary', () => {
    const days = [day('2026-12-27', 1), day('2026-12-29', 4), day('2027-01-02', 2), day('2027-01-03', 5), day('2026-12-04', 1), day('2026-12-03', 1)];
    expect(activeDays(days, '2027-01-02', 7)).toBe(3);   // 12-27 to 01-02
    expect(activeDays(days, '2027-01-02', 30)).toBe(4);  // 12-04 to 01-02 (12-03 falls outside; 01-03 is after today)
    expect(activeDays([], '2027-01-02', 7)).toBe(0);
  });
});

describe('weekComparison', () => {
  const today = '2026-12-21';
  it('compares the last 7 days with the 7 before them, each as answered, correct and percent', () => {
    const days = [day('2026-12-08', 10, 5), day('2026-12-14', 2, 2), day('2026-12-15', 12, 6), day('2026-12-21', 4, 4)];
    expect(weekComparison(days, today)).toEqual({ last: { answered: 16, correct: 10, percent: 63 }, previous: { answered: 12, correct: 7, percent: 58 }, comparable: true });
  });
  it('is comparable only when BOTH windows have at least the minimum, boundary included', () => {
    const enough = (d: string, n = MIN_WINDOW_ANSWERS) => day(d, n, 1);
    expect(weekComparison([enough('2026-12-10'), enough('2026-12-20')], today).comparable).toBe(true);
    expect(weekComparison([enough('2026-12-10', 9), enough('2026-12-20')], today).comparable).toBe(false);
    expect(weekComparison([enough('2026-12-10'), enough('2026-12-20', 9)], today).comparable).toBe(false);
    expect(weekComparison([enough('2026-12-20')], today).comparable).toBe(false);
    expect(weekComparison([], today)).toEqual({ last: { answered: 0, correct: 0, percent: null }, previous: { answered: 0, correct: 0, percent: null }, comparable: false });
  });
  it('puts day 7 back in the last window and day 8 back in the previous one', () => {
    const w = weekComparison([day('2026-12-15', 1, 1), day('2026-12-14', 1, 0)], today);
    expect(w.last.answered).toBe(1); expect(w.previous.answered).toBe(1);
  });
  it('produces numbers only, with no verdict fields', () => {
    expect(Object.keys(weekComparison([], today)).sort()).toEqual(['comparable', 'last', 'previous']);
  });
});
