import { describe, expect, it } from 'vitest';
import { formatLabels, labelFor, share, typeLabels } from './patternLabels';

describe('pattern labels', () => {
  it('names every question format the API can return for a student', () => {
    for (const key of ['SINGLE_CORRECT', 'MULTIPLE_STATEMENTS', 'MATCH_FOLLOWING', 'ASSERTION_REASON', 'CHRONOLOGY']) expect(formatLabels[key].name).toBeTruthy();
  });
  it('falls back to a readable name for an unknown type and to nothing for a missing one', () => {
    expect(labelFor(typeLabels, 'SCHEME_OR_POLICY')).toBe('Schemes and policies');
    expect(labelFor(typeLabels, 'NEW_KIND')).toBe('new kind');
    expect(labelFor(typeLabels, null)).toBe('');
  });
  it('computes a share without dividing by zero', () => {
    expect(share(1, 4)).toBe(25);
    expect(share(3, 0)).toBe(0);
  });
});
