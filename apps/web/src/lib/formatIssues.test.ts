import { describe, expect, it } from 'vitest';
import { formatIssues } from './formatIssues';

describe('formatIssues', () => {
  it('formats paths and messages', () => expect(formatIssues([{ path: ['items', 3, 'answerLabel'], message: 'bad' }, { message: 'top' }])).toEqual(['items.3.answerLabel: bad', 'top']));
  it('caps the list', () => {
    const lines = formatIssues(Array.from({ length: 13 }, (_, i) => ({ path: [i], message: 'm' })));
    expect(lines).toHaveLength(11); expect(lines[10]).toBe('+3 more');
  });
  it('handles none', () => expect(formatIssues(undefined)).toEqual([]));
});
