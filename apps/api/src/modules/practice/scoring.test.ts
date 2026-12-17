import { describe, expect, it } from 'vitest';
import { defaultScheme, paperNumber, pointsFor, schemeOf } from './scoring';

const uppcs = schemeOf(defaultScheme('UPPCS', 'PRELIMS', 'GS-I')!)!;
const csat = schemeOf(defaultScheme('UPPCS', 'PRELIMS', 'GS-II')!)!;

describe('scoring', () => {
  it('uses the printed UPPCS Prelims scheme: 200 marks over 150 questions, one-third penalty', () => {
    expect(uppcs.marksPerQuestion).toBeCloseTo(1.3333, 4);
    expect(uppcs.negativeMarks).toBeCloseTo(0.4444, 4);
    expect(defaultScheme('UPPCS', 'MAINS', 'GS-I')).toBeNull();
    expect(defaultScheme('OTHER', 'PRELIMS', 'GS-I')).toBeNull();
  });
  it('GS Paper 2 is 200 marks over 100 questions: +2 for right, -0.67 for wrong', () => {
    expect(pointsFor('PYQ', 'correct', csat)).toBe(2);
    expect(pointsFor('PYQ', 'wrong', csat)).toBeCloseTo(-0.6667, 4);
    expect(pointsFor('PYQ', 'skipped', csat)).toBe(0);
    expect(100 * pointsFor('PYQ', 'correct', csat)).toBe(200);
  });
  it('recognises the paper from its code and gives no guess for an unknown paper', () => {
    for (const code of ['GS-I', 'gs 1', 'GS1']) expect(paperNumber(code)).toBe(1);
    for (const code of ['GS-II', 'gs 2', 'CSAT']) expect(paperNumber(code)).toBe(2);
    expect(paperNumber(null)).toBeNull();
    expect(paperNumber('Optional')).toBeNull();
    expect(defaultScheme('UPPCS', 'PRELIMS', null)).toBeNull();
  });
  it('scores PYQ mode by the exam: marks for right, penalty for wrong, nothing for a skip', () => {
    expect(pointsFor('PYQ', 'correct', uppcs)).toBeCloseTo(1.3333, 4);
    expect(pointsFor('PYQ', 'wrong', uppcs)).toBeCloseTo(-0.4444, 4);
    expect(pointsFor('PYQ', 'skipped', uppcs)).toBe(0);
  });
  it('scores practice mode as 1 for right and 0 for wrong or skipped', () => {
    expect(pointsFor('PRACTICE', 'correct', uppcs)).toBe(1);
    expect(pointsFor('PRACTICE', 'wrong', uppcs)).toBe(0);
    expect(pointsFor('PRACTICE', 'skipped', uppcs)).toBe(0);
  });
  it('falls back to practice points when the paper has no scheme, and never scores an unjudged answer', () => {
    expect(pointsFor('PYQ', 'correct', null)).toBe(1);
    expect(pointsFor('PYQ', 'wrong', null)).toBe(0);
    expect(pointsFor('PYQ', 'unscored', uppcs)).toBe(0);
    expect(schemeOf({ marksPerQuestion: null, negativeMarks: null })).toBeNull();
  });
  it('a full paper of 150 right answers is 200 marks', () => {
    expect(150 * pointsFor('PYQ', 'correct', uppcs)).toBeCloseTo(200, 3);
  });
});
