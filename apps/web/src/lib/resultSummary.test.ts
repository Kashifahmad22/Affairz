import { describe, expect, it } from 'vitest';
import { resultSummary, type ResultLike } from './resultSummary';

const r = (outcome: ResultLike['outcome'], points: number, subject: string | null = 'Polity', format: string | null = 'SINGLE_CORRECT'): ResultLike => ({ outcome, points, subject, format });

describe('resultSummary', () => {
  it('counts a mixed set and gives accuracy as right out of right plus wrong', () => {
    const s = resultSummary([r('correct', 1), r('correct', 1), r('wrong', 0), r('skipped', 0)]);
    expect([s.total, s.correct, s.wrong, s.skipped, s.points, s.accuracy, s.scored]).toEqual([4, 2, 1, 1, 2, 67, 3]);
    expect(s.marksLost).toBe(0);
  });
  it('handles an all-right set', () => {
    const s = resultSummary([r('correct', 2), r('correct', 2)]);
    expect([s.accuracy, s.marksLost, s.points]).toEqual([100, 0, 4]);
    expect(s.bySubject).toEqual([{ name: 'Polity', right: 2, wrong: 0, skipped: 0, accuracy: 100 }]);
  });
  it('handles an all-skipped set without dividing by zero', () => {
    const s = resultSummary([r('skipped', 0), r('skipped', 0)]);
    expect([s.accuracy, s.scored, s.skipped, s.points]).toEqual([0, 0, 2, 0]);
    expect(Number.isNaN(s.accuracy)).toBe(false);
    expect(s.bySubject[0]).toEqual({ name: 'Polity', right: 0, wrong: 0, skipped: 2, accuracy: 0 });
  });
  it('keeps a question with no answer key out of accuracy and the breakdowns', () => {
    const s = resultSummary([r('unscored', 0), r('correct', 1)]);
    expect([s.total, s.unmarked, s.scored, s.accuracy]).toEqual([2, 1, 1, 100]);
    expect(s.bySubject.map((row) => row.right + row.wrong + row.skipped)).toEqual([1]);
  });
  it('adds up the marks lost to wrong answers under negative marking', () => {
    const s = resultSummary([r('correct', 2), r('wrong', -0.66), r('wrong', -0.66), r('skipped', 0)]);
    expect(s.marksLost).toBe(1.32);
    expect(s.points).toBe(0.68);
  });
  it('returns zeros and empty breakdowns for no results', () => {
    const s = resultSummary([]);
    expect([s.total, s.points, s.accuracy, s.marksLost, s.scored]).toEqual([0, 0, 0, 0, 0]);
    expect(s.bySubject).toEqual([]);
    expect(s.byFormat).toEqual([]);
  });
  it('counts a repeat attempt like any other, as the points say (0 for a repeat)', () => {
    const s = resultSummary([r('correct', 0), r('wrong', 0)]);
    expect([s.correct, s.wrong, s.points, s.accuracy]).toEqual([1, 1, 0, 50]);
  });
  it('lists the weakest subject first and leaves out questions without a subject or style', () => {
    const s = resultSummary([r('correct', 1, 'Polity'), r('wrong', 0, 'Economy'), r('wrong', 0, 'Economy'), r('correct', 1, 'Economy'), r('wrong', 0, null, null)]);
    expect(s.bySubject.map((row) => [row.name, row.accuracy])).toEqual([['Economy', 33], ['Polity', 100]]);
    expect(s.byFormat).toEqual([{ name: 'SINGLE_CORRECT', right: 2, wrong: 2, skipped: 0, accuracy: 50 }]);
  });
  it('puts a group with nothing scored last', () => {
    const s = resultSummary([r('skipped', 0, 'Geography'), r('wrong', 0, 'Polity')]);
    expect(s.bySubject.map((row) => row.name)).toEqual(['Polity', 'Geography']);
  });
});
