import { describe, expect, it } from 'vitest';
import { MIN_GROUP, accuracyPercent, bucketOf, cohortLine, shown, subjectLine, weekStartIst } from './learningRules';

describe('learning rules', () => {
  it('sorts a student into one of four buckets, with nothing left over', () => {
    expect([1, 4, 5, 19, 20, 49, 50, 5000].map(bucketOf)).toEqual(['b1', 'b1', 'b2', 'b2', 'b3', 'b3', 'b4', 'b4']);
    expect(bucketOf(0)).toBeNull();
  });
  it('withholds a count behind fewer than 5 students and shows it at 5', () => {
    expect(MIN_GROUP).toBe(5); expect(shown(4, 99)).toBeNull(); expect(shown(5, 99)).toBe(99);
  });
  it('finds the Monday of the India-time week, including across the Sunday night boundary', () => {
    expect(weekStartIst(new Date('2026-12-21T00:00:00Z'))).toBe('2026-12-21'); // Monday
    expect(weekStartIst(new Date('2026-12-27T12:00:00Z'))).toBe('2026-12-21'); // Sunday noon UTC
    expect(weekStartIst(new Date('2026-12-27T18:30:00Z'))).toBe('2026-12-28'); // 00:00 Monday in India
    expect(weekStartIst(new Date('2027-01-03T10:00:00Z'))).toBe('2026-12-28'); // across the year end
  });
  it('rounds accuracy to a whole percent and has none when nothing was scored', () => {
    expect(accuracyPercent(2, 1)).toBe(67); expect(accuracyPercent(0, 0)).toBeNull(); expect(accuracyPercent(0, 3)).toBe(0);
  });
  it('shows a subject with its counts at 5 students and only its name below that', () => {
    expect(subjectLine({ subject: 'Polity', students: 5, correct: 6, wrong: 4 })).toEqual({ subject: 'Polity', withheld: false, students: 5, scored: 10, correct: 6, wrong: 4, accuracyPercent: 60 });
    expect(subjectLine({ subject: 'Polity', students: 4, correct: 6, wrong: 4 })).toEqual({ subject: 'Polity', withheld: true, students: null, scored: null, correct: null, wrong: null, accuracyPercent: null });
  });
  it('treats the current signup week as too recent, small cohorts as withheld and the rest as shown', () => {
    expect(cohortLine({ weekStart: '2026-12-21', signedUp: 9, answeredLater: 0 }, '2026-12-21')).toMatchObject({ status: 'too_recent', answeredLater: null });
    expect(cohortLine({ weekStart: '2026-12-14', signedUp: 4, answeredLater: 3 }, '2026-12-21')).toEqual({ weekStart: '2026-12-14', status: 'withheld', signedUp: null, answeredLater: null });
    expect(cohortLine({ weekStart: '2026-12-14', signedUp: 8, answeredLater: 3 }, '2026-12-21')).toEqual({ weekStart: '2026-12-14', status: 'ok', signedUp: 8, answeredLater: 3 });
  });
});
