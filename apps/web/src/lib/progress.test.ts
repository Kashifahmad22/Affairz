import { describe, expect, it } from 'vitest';
import { buildWeeks, formatMarks, level } from './progress';

describe('progress helpers', () => {
  it('formats marks with a sign and two decimals', () => {
    expect(formatMarks(1.333333)).toBe('+1.33');
    expect(formatMarks(-0.4444)).toBe('−0.44');
    expect(formatMarks(0)).toBe('0');
    expect(formatMarks(-0.001)).toBe('0');
  });
  it('builds 53 weeks of 7 days ending today, with nothing after today', () => {
    const weeks = buildWeeks([{ date: '2026-12-16', answered: 4, correct: 3 }], '2026-12-17'); // a Thursday
    expect(weeks).toHaveLength(53);
    const last = weeks[52]!;
    expect(last.map((cell) => cell?.date ?? null)).toEqual(['2026-12-13', '2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', null, null]);
    expect(last[3]).toMatchObject({ answered: 4, correct: 3 });
    expect(weeks[0]![0]!.date <= '2025-12-21').toBe(true);
  });
  it('maps counts to five shades', () => {
    expect([0, 1, 2, 3, 5, 6, 10, 11, 40].map(level)).toEqual([0, 1, 1, 2, 2, 3, 3, 4, 4]);
  });
});
