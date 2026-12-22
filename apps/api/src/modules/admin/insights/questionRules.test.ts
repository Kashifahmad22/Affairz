import { describe, expect, it } from 'vitest';
import { MIN_SCORED, MIN_STUDENTS, questionLine, decodeCursor, encodeCursor } from './questionRules';

const base = { answersSaved: 40, students: 10, scoredStudents: 10, scored: 30, correct: 20, skipped: 2, topWrong: null as { label: string; n: number } | null };

describe('questionLine', () => {
  it('needs at least 20 scored answers from at least 5 students before it shows any rate', () => {
    expect([MIN_SCORED, MIN_STUDENTS]).toEqual([20, 5]);
    const few = questionLine({ ...base, scored: 19, correct: 0 });
    expect(few).toMatchObject({ sample: 'too_few', accuracyPercent: null, right: null, wrong: null, skipped: null, worthChecking: false, mostChosenWrong: null });
    expect(few.answersSaved).toBe(40);
    expect(questionLine({ ...base, scoredStudents: 4 })).toMatchObject({ sample: 'too_few', accuracyPercent: null });
    expect(questionLine(base)).toMatchObject({ sample: 'ok', accuracyPercent: 67, right: 20, wrong: 10, skipped: 2, worthChecking: false });
  });

  it('flags "worth checking" when under 15% are right', () => {
    const line = questionLine({ ...base, scored: 40, correct: 5, topWrong: { label: 'B', n: 10 } });
    expect(line.worthChecking).toBe(true);
    expect(line.mostChosenWrong).toEqual({ label: 'B', sharePercent: 29 });
    expect(questionLine({ ...base, scored: 40, correct: 6 }).worthChecking).toBe(false); // exactly 15% is not under 15%
  });

  it('flags it when at least half are wrong and one wrong option holds at least 80% of the wrong answers', () => {
    expect(questionLine({ ...base, scored: 40, correct: 20, topWrong: { label: 'C', n: 16 } }).worthChecking).toBe(true);
    expect(questionLine({ ...base, scored: 40, correct: 20, topWrong: { label: 'C', n: 15 } }).worthChecking).toBe(false);
    expect(questionLine({ ...base, scored: 40, correct: 21, topWrong: { label: 'C', n: 19 } }).worthChecking).toBe(false); // under half wrong
  });

  it('never names a wrong option unless the question is flagged', () => {
    expect(questionLine({ ...base, topWrong: { label: 'B', n: 8 } }).mostChosenWrong).toBeNull();
  });
});

describe('cursor', () => {
  it('round-trips an offset and refuses anything else', () => {
    expect(decodeCursor(encodeCursor(150))).toBe(150);
    expect(decodeCursor(undefined)).toBe(0);
    for (const bad of ['x', '!!', encodeCursor(-1), Buffer.from('1.5').toString('base64url')]) expect(decodeCursor(bad)).toBeNull();
  });
});
