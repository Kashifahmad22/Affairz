import { describe, expect, it } from 'vitest';
import { formatQuestion, oneLine } from './questionText';

describe('formatQuestion', () => {
  it('joins lines wrapped mid-sentence and keeps statements on their own lines', () => {
    const raw = 'In the contexts of Indian history, which of the\nfollowing statement/s is/are correct regarding\nVaikom Satyagraha?\n1. It was a satyagraha against\nuntouchability.\n2. Mahatma Gandhi participated in this\nSatyagraha.\nSelect the correct answer using the codes given\nbelow.\nCodes:';
    expect(formatQuestion(raw)).toBe('In the contexts of Indian history, which of the following statement/s is/are correct regarding Vaikom Satyagraha?\n1. It was a satyagraha against untouchability.\n2. Mahatma Gandhi participated in this Satyagraha.\nSelect the correct answer using the codes given below.\nCodes:');
  });
  it('keeps Assertion and Reason on separate lines but not a wrapped "Assertion (A) and" phrase', () => {
    const raw = 'Given below are two statements, one is labelled as\nAssertion (A) and other as Reason (R):\nAssertion (A): The Mughal Empire was originally\na Military State.\nReason (R): The vitality depended on its\nmilitary power.';
    expect(formatQuestion(raw)).toBe('Given below are two statements, one is labelled as Assertion (A) and other as Reason (R):\nAssertion (A): The Mughal Empire was originally a Military State.\nReason (R): The vitality depended on its military power.');
  });
  it('handles empty input and one-line options', () => {
    expect(formatQuestion(null)).toBe('');
    expect(formatQuestion('  \n ')).toBe('');
    expect(oneLine('Only 1 and\n3')).toBe('Only 1 and 3');
  });
});
