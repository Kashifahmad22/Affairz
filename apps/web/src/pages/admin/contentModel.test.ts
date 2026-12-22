import { describe, expect, it } from 'vitest';
import { metricLabel, ofText, questionLabel } from './contentModel';

describe('contentModel', () => {
  it('writes "x of y", and never a percentage of nothing', () => {
    expect(ofText(3, 40)).toBe('3 of 40');
    expect(ofText(0, 0)).toBe('none yet');
  });
  it('names a saved question, leaving out a missing number', () => {
    expect(questionLabel({ year: 2023, paperName: 'Paper I', questionNumber: 7 })).toBe('2023, Paper I, question 7');
    expect(questionLabel({ year: 2023, paperName: 'Paper I', questionNumber: null })).toBe('2023, Paper I');
  });
  it('turns a metric key into words', () => {
    expect(metricLabel('recall_at_5')).toBe('recall at 5');
    expect(metricLabel('meanReciprocalRank')).toBe('mean reciprocal rank');
  });
});
