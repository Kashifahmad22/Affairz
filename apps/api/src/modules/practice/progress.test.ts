import { describe, expect, it } from 'vitest';
import { buildProgress, countedAttempts, dayOf, streakOf, type AttemptRow } from './progress';

const GS1 = { year: 2021, marksPerQuestion: 200 / 150, negativeMarks: 200 / 150 / 3 };
const GS2 = { year: 2021, marksPerQuestion: 2, negativeMarks: 2 / 3 };
const row = (id: string, at: string, over: Partial<AttemptRow> = {}): AttemptRow => ({ id, createdAt: new Date(at), mode: 'PYQ', isCorrect: true, selectedOptionId: 'o', points: 1.3333, pyqQuestion: { id: `q${id}`, questionEn: `Question ${id}`, subject: { nameEn: 'Polity' }, paper: GS1 }, ...over });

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
  describe('math audit', () => {
    const ans = (id: string, q: string, at: string, over: Partial<AttemptRow> = {}) => row(id, at, { pyqQuestion: { id: q, questionEn: q, subject: { nameEn: 'Polity' }, paper: GS1 }, ...over });
    it('150 right answers in GS Paper 1 are 200 marks, and 100 right answers in GS Paper 2 are 200 marks', () => {
      const gs1 = Array.from({ length: 150 }, (_, i) => ans(`a${i}`, `a${i}`, '2026-12-17T05:00:00Z'));
      const gs2 = Array.from({ length: 100 }, (_, i) => ans(`b${i}`, `b${i}`, '2026-12-17T05:00:00Z', { pyqQuestion: { id: `b${i}`, questionEn: 'x', subject: null, paper: GS2 } }));
      expect(buildProgress(gs1, 0).pyq.points).toBeCloseTo(200, 6);
      expect(buildProgress(gs2, 0).pyq.points).toBeCloseTo(200, 6);
    });
    it('worked example: 3 right and 2 wrong in GS-I, 2 right and 1 wrong in GS-II, 1 skip', () => {
      const rows = [
        ...[1, 2, 3].map((n) => ans(`r${n}`, `r${n}`, '2026-12-17T05:00:00Z')),
        ...[1, 2].map((n) => ans(`w${n}`, `w${n}`, '2026-12-17T05:00:00Z', { isCorrect: false })),
        ...[1, 2].map((n) => ans(`c${n}`, `c${n}`, '2026-12-17T05:00:00Z', { pyqQuestion: { id: `c${n}`, questionEn: 'x', subject: null, paper: GS2 } })),
        ans('cw', 'cw', '2026-12-17T05:00:00Z', { isCorrect: false, pyqQuestion: { id: 'cw', questionEn: 'x', subject: null, paper: GS2 } }),
        ans('s', 's', '2026-12-17T05:00:00Z', { selectedOptionId: null, isCorrect: null }),
      ];
      // 3 x 4/3 - 2 x 4/9 + 2 x 2 - 2/3 = 4 - 0.8889 + 4 - 0.6667 = 6.4444
      const progress = buildProgress(rows, 0);
      expect(progress.pyq.points).toBeCloseTo(6.4444, 4);
      expect(progress.pyq).toMatchObject({ attempted: 9, correct: 5, wrong: 3, skipped: 1 });
      expect(progress.practice.points).toBe(0);
    });
    it('a question counts once per mode: answering it again adds no marks and no extra right or wrong', () => {
      const rows = [ans('1', 'q', '2026-12-17T05:00:00Z', { isCorrect: false }), ans('2', 'q', '2026-12-17T06:00:00Z'), ans('3', 'q', '2026-12-17T07:00:00Z')];
      const progress = buildProgress(rows, 0);
      expect(progress.pyq).toMatchObject({ attempted: 1, correct: 0, wrong: 1 });
      expect(progress.pyq.points).toBeCloseTo(-0.4444, 4);
      expect(progress.repeats).toBe(2);
      expect(progress.days).toEqual([{ date: '2026-12-17', answered: 3, correct: 2 }]);
      expect(progress.recent.filter((r) => r.counted)).toHaveLength(1);
    });
    it('a skipped question that is answered later counts as the answer; the same question in the other mode counts separately', () => {
      const rows = [ans('1', 'q', '2026-12-17T05:00:00Z', { selectedOptionId: null, isCorrect: null }), ans('2', 'q', '2026-12-17T06:00:00Z'), ans('3', 'q', '2026-12-17T07:00:00Z', { mode: 'PRACTICE' })];
      const progress = buildProgress(rows, 0);
      expect(progress.pyq).toMatchObject({ attempted: 1, correct: 1, skipped: 0 });
      expect(progress.practice).toMatchObject({ attempted: 1, correct: 1 });
      expect(progress.practice.points).toBe(1);
      expect(countedAttempts(rows)).toEqual(new Set(['2', '3']));
    });
    it('ignores the number stored with an old attempt: marks come from the paper scheme as it is now', () => {
      const stale = [ans('1', 'q1', '2026-12-17T05:00:00Z', { points: 1.3333, pyqQuestion: { id: 'q1', questionEn: 'x', subject: null, paper: GS2 } })];
      expect(buildProgress(stale, 0).pyq.points).toBe(2);
    });
    it('a paper with no scheme falls back to practice points instead of guessing marks', () => {
      const rows = [ans('1', 'q1', '2026-12-17T05:00:00Z', { pyqQuestion: { id: 'q1', questionEn: 'x', subject: null, paper: { year: 2021 } } })];
      expect(buildProgress(rows, 0).pyq.points).toBe(1);
    });
  });
});
