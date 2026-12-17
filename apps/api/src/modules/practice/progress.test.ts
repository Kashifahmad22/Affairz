import { describe, expect, it } from 'vitest';
import { buildProgress, dayOf, streakOf, type AttemptRow } from './progress';

const row = (id: string, at: string, over: Partial<AttemptRow> = {}): AttemptRow => ({ id, createdAt: new Date(at), mode: 'PYQ', isCorrect: true, selectedOptionId: 'o', points: 1.3333, pyqQuestion: { id: `q${id}`, questionEn: `Question ${id}`, subject: { nameEn: 'Polity' }, paper: { year: 2021 } }, ...over });

describe('progress', () => {
  it('uses the student calendar day, so a late-evening answer in India is today there', () => {
    expect(dayOf(new Date('2026-12-17T20:00:00Z'), 330)).toBe('2026-12-18');
    expect(dayOf(new Date('2026-12-17T20:00:00Z'), 0)).toBe('2026-12-17');
  });
  it('counts the streak from today or yesterday and finds the best run', () => {
    expect(streakOf(new Set(['2026-12-15', '2026-12-16', '2026-12-17']), '2026-12-17')).toEqual({ current: 3, best: 3, studiedToday: true });
    expect(streakOf(new Set(['2026-12-15', '2026-12-16']), '2026-12-17')).toEqual({ current: 2, best: 2, studiedToday: false });
    expect(streakOf(new Set(['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-16']), '2026-12-17')).toEqual({ current: 1, best: 3, studiedToday: false });
    expect(streakOf(new Set(), '2026-12-17')).toEqual({ current: 0, best: 0, studiedToday: false });
    expect(streakOf(new Set(['2026-12-31', '2027-01-01']), '2027-01-01').current).toBe(2);
  });
  it('tallies right, wrong, skipped and unscored, with marks by mode, and does not let a skip extend the streak', () => {
    const rows = [
      row('1', '2026-12-17T05:00:00Z'),
      row('2', '2026-12-17T06:00:00Z', { isCorrect: false, points: -0.4444 }),
      row('3', '2026-12-17T07:00:00Z', { selectedOptionId: null, isCorrect: null, points: 0 }),
      row('4', '2026-12-16T07:00:00Z', { selectedOptionId: null, isCorrect: null, points: 0 }),
      row('5', '2026-12-15T07:00:00Z', { mode: 'PRACTICE', points: 1, pyqQuestion: { id: 'q5', questionEn: 'Q5', subject: null, paper: { year: 2020 } } }),
      row('6', '2026-12-15T08:00:00Z', { isCorrect: null, points: 0 }),
    ];
    const progress = buildProgress(rows, 0, new Date('2026-12-17T12:00:00Z'));
    expect(progress.totals).toMatchObject({ attempted: 6, correct: 2, wrong: 1, skipped: 2, unscored: 1 });
    expect(progress.pyq.points).toBeCloseTo(0.8889, 4);
    expect(progress.practice.points).toBe(1);
    expect(progress.totals.accuracy).toBe(67);
    expect(progress.streak).toEqual({ current: 1, best: 1, studiedToday: true });
    expect(progress.days).toEqual([{ date: '2026-12-15', answered: 2, correct: 1 }, { date: '2026-12-17', answered: 2, correct: 1 }]);
    expect(progress.bySubject.map((s) => s.subject)).toEqual(['Polity', 'Unclassified']);
    expect(progress.recent[0]!.question.text).toBe('Question 3');
  });
});
