import { describe, expect, it } from 'vitest';
import { buildProgress, type AttemptRow } from './progress';

/**
 * B5.0 characterisation of GET /practice/progress as it behaves today (before Progress Insights).
 * B5.1 to B5.3 must keep every field and value here unchanged; these fixtures pin the whole response.
 */
const GS1 = { year: 2021, marksPerQuestion: 2, negativeMarks: 0.5 };
const row = (id: string, at: string, over: Partial<AttemptRow> & { q?: string; subject?: string | null; kind?: 'PYQ' | 'CA' } = {}): AttemptRow => {
  const { q = `q${id}`, subject = 'Polity', kind, ...rest } = over;
  return { id, createdAt: new Date(at), mode: 'PYQ', isCorrect: true, selectedOptionId: 'o', points: 2, pyqQuestion: { id: q, questionEn: `Text ${q}`, ...(kind ? { kind } : {}), subject: subject ? { nameEn: subject } : null, paper: GS1 }, ...rest };
};

describe('progress response baseline', () => {
  it('pins the full response for a fixed fixture, including repeats, modes, skips, unscored and subjects', () => {
    const rows = [
      row('1', '2026-12-10T05:00:00Z'),
      row('2', '2026-12-11T05:00:00Z', { isCorrect: false }),
      row('3', '2026-12-11T06:00:00Z', { q: 'q2', isCorrect: true }),                       // retry of q2 in the same mode: a repeat
      row('4', '2026-12-12T05:00:00Z', { subject: 'Economy', selectedOptionId: null, isCorrect: null }),
      row('5', '2026-12-12T06:00:00Z', { mode: 'PRACTICE', q: 'ca:c1', kind: 'CA', subject: 'Economy' }),
      row('6', '2026-12-12T07:00:00Z', { mode: 'PRACTICE', q: 'q1' }),                      // same question, other mode: counted separately
      row('7', '2026-12-12T08:00:00Z', { subject: null, isCorrect: null }),                 // unscored, no subject
    ];
    const progress = buildProgress(rows, 0, new Date('2026-12-12T12:00:00Z'));
    expect(progress).toEqual({
      totals: { attempted: 6, correct: 3, wrong: 1, skipped: 1, unscored: 1, points: 3.5, accuracy: 75 },
      pyq: { attempted: 4, correct: 1, wrong: 1, skipped: 1, unscored: 1, points: 1.5, accuracy: 50 },
      practice: { attempted: 2, correct: 2, wrong: 0, skipped: 0, unscored: 0, points: 2, accuracy: 100 },
      repeats: 1,
      streak: { current: 3, best: 3, studiedToday: true },
      today: '2026-12-12',
      days: [{ date: '2026-12-10', answered: 1, correct: 1 }, { date: '2026-12-11', answered: 2, correct: 1 }, { date: '2026-12-12', answered: 3, correct: 2 }],
      bySubject: expect.any(Array),
      recent: expect.any(Array),
    });
    expect(progress.totals.attempted + progress.repeats).toBe(rows.length);
    const bySubject = Object.fromEntries(progress.bySubject.map((s) => [s.subject, s]));
    expect(Object.keys(bySubject).sort()).toEqual(['Economy', 'Polity', 'Unclassified']);
    expect(bySubject.Polity).toMatchObject({ attempted: 3, correct: 2, wrong: 1, accuracy: 67 });
    expect(bySubject.Economy).toMatchObject({ attempted: 2, correct: 1, skipped: 1, accuracy: 100 });
    expect(bySubject.Unclassified).toMatchObject({ attempted: 1, unscored: 1, accuracy: 0 });
    expect(progress.recent).toHaveLength(7);
    expect(progress.recent[0]).toMatchObject({ id: '7', mode: 'PYQ', outcome: 'unscored' });
    expect(progress.recent.find((r) => r.id === '5')?.question).toMatchObject({ id: 'ca:c1', kind: 'CA' });
  });

  it('days and streak include repeated answers although the totals count a question once per mode', () => {
    const rows = [row('a', '2026-12-10T05:00:00Z'), row('b', '2026-12-11T05:00:00Z', { q: 'qa' }), row('c', '2026-12-11T06:00:00Z', { q: 'qa' })];
    const progress = buildProgress(rows, 0, new Date('2026-12-11T12:00:00Z'));
    expect(progress.totals.attempted).toBe(1); expect(progress.repeats).toBe(2);
    expect(progress.days).toEqual([{ date: '2026-12-10', answered: 1, correct: 1 }, { date: '2026-12-11', answered: 2, correct: 2 }]);
    expect(progress.streak).toEqual({ current: 2, best: 2, studiedToday: true });
  });

  it('reports accuracy 0 (not a missing value) when no answer has been scored', () => {
    const progress = buildProgress([row('s', '2026-12-10T05:00:00Z', { selectedOptionId: null, isCorrect: null }), row('u', '2026-12-10T06:00:00Z', { isCorrect: null })], 0, new Date('2026-12-10T12:00:00Z'));
    expect(progress.totals).toMatchObject({ attempted: 2, correct: 0, wrong: 0, skipped: 1, unscored: 1, accuracy: 0 });
    expect(progress.bySubject[0]).toMatchObject({ subject: 'Polity', accuracy: 0 });
  });

  it('returns a complete, zeroed response for a student with no answers', () => {
    const empty = { attempted: 0, correct: 0, wrong: 0, skipped: 0, unscored: 0, points: 0, accuracy: 0 };
    expect(buildProgress([], 0, new Date('2026-12-10T12:00:00Z'))).toEqual({ totals: empty, pyq: empty, practice: empty, repeats: 0, streak: { current: 0, best: 0, studiedToday: false }, today: '2026-12-10', days: [], bySubject: [], recent: [] });
  });

  it('a skipped-only day does not appear in days or extend the streak', () => {
    const progress = buildProgress([row('k', '2026-12-10T05:00:00Z', { selectedOptionId: null, isCorrect: null })], 0, new Date('2026-12-10T12:00:00Z'));
    expect(progress.days).toEqual([]); expect(progress.streak.current).toBe(0);
  });
});
