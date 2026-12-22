import { describe, expect, it } from 'vitest';
import { STALE_DAYS, mixLines, numericScalars, snippet, staleCutoff } from './contentRules';

const now = new Date('2026-12-22T10:00:00Z');

describe('stale drafts', () => {
  it('uses 14 days as the line, counted from when the draft was added', () => {
    expect(STALE_DAYS).toBe(14);
    expect(staleCutoff(now).toISOString()).toBe('2026-12-08T10:00:00.000Z');
  });
});

describe('mixLines', () => {
  it('sorts by count then name, keeps the biggest few and folds the rest into one line that says how many it holds', () => {
    const rows = [{ name: 'B', n: 3 }, { name: 'A', n: 3 }, { name: 'C', n: 9 }, { name: 'D', n: 1 }, { name: 'E', n: 1 }];
    expect(mixLines(rows, 3)).toEqual([{ name: 'C', n: 9 }, { name: 'A', n: 3 }, { name: 'B', n: 3 }, { name: 'Other (2 more)', n: 2 }]);
  });
  it('leaves a short list alone and ignores empty rows', () => {
    expect(mixLines([{ name: 'A', n: 2 }, { name: 'Z', n: 0 }], 5)).toEqual([{ name: 'A', n: 2 }]);
  });
});

describe('snippet', () => {
  it('collapses white space and cuts long text at 140 characters with an ellipsis', () => {
    expect(snippet('  a \n  b  ')).toBe('a b');
    const long = snippet('x'.repeat(300));
    expect(long).toHaveLength(140);
    expect(long.endsWith('…')).toBe(true);
    expect(snippet('y'.repeat(140))).toBe('y'.repeat(140));
  });
});

describe('numericScalars', () => {
  it('keeps only top-level finite numbers, in key order, at most 12', () => {
    const metrics = { b: 2, a: 1.5, text: 'x', nested: { n: 1 }, list: [1], flag: true, nan: Number.NaN, nothing: null };
    expect(numericScalars(metrics)).toEqual([{ key: 'a', value: 1.5 }, { key: 'b', value: 2 }]);
    const many = Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`k${String(i).padStart(2, '0')}`, i]));
    expect(numericScalars(many)).toHaveLength(12);
  });
  it('tolerates a metrics value that is not an object', () => {
    expect(numericScalars(null)).toEqual([]);
    expect(numericScalars([1, 2])).toEqual([]);
    expect(numericScalars('x')).toEqual([]);
  });
});
