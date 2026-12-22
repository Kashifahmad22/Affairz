import { describe, expect, it } from 'vitest';
import { answerCount, dayText } from './usersModel';

describe('users model', () => {
  it('adds the answers from both tables', () => { expect(answerCount({ answers: { pyq: 2, currentAffairs: 3 } })).toBe(5); });
  it('shows the India-time day and says "never" with no date', () => {
    expect(dayText('2026-12-21T19:00:00Z')).toBe('22 Dec 2026'); // 00:30 on the 22nd in India
    expect(dayText(null)).toBe('never');
  });
});
