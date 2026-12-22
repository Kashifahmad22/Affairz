import { describe, expect, it } from 'vitest';
import { fillDaily, istDate, istDayStart, parseWindow, windowDays } from './window';

describe('parseWindow', () => {
  it('defaults to 30 days and accepts whole days up to 90', () => {
    expect(parseWindow(undefined)).toBe(30);
    expect(parseWindow('7')).toBe(7);
    expect(parseWindow('90')).toBe(90);
  });
  it('refuses zero, negatives, fractions, text and anything over 90', () => {
    for (const bad of ['0', '-3', '1.5', 'abc', '91', '365', '', ['7', '30']]) expect(parseWindow(bad)).toEqual({ error: expect.any(String) });
  });
});

describe('Indian Standard Time days', () => {
  it('puts 18:29 UTC on the same IST day and 18:30 UTC on the next', () => {
    expect(istDate(new Date('2026-12-21T18:29:59Z'))).toBe('2026-12-21');
    expect(istDate(new Date('2026-12-21T18:30:00Z'))).toBe('2026-12-22');
  });
  it('starts an IST day at 18:30 UTC the evening before', () => {
    expect(istDayStart(new Date('2026-12-22T03:00:00Z')).toISOString()).toBe('2026-12-21T18:30:00.000Z');
    expect(istDayStart(new Date('2026-12-21T18:30:00Z')).toISOString()).toBe('2026-12-21T18:30:00.000Z');
  });
});

describe('windowDays', () => {
  it('lists exactly N IST dates ending today, oldest first, and starts at the first IST midnight', () => {
    const { start, dates } = windowDays(new Date('2026-12-22T03:00:00Z'), 3);
    expect(dates).toEqual(['2026-12-20', '2026-12-21', '2026-12-22']);
    expect(start.toISOString()).toBe('2026-12-19T18:30:00.000Z');
  });
  it('crosses a month boundary', () => {
    expect(windowDays(new Date('2027-01-01T03:00:00Z'), 3).dates).toEqual(['2026-12-30', '2026-12-31', '2027-01-01']);
  });
});

describe('fillDaily', () => {
  it('gives every date a number, using 0 only for a day that was counted and had no rows', () => {
    expect(fillDaily(['a', 'b', 'c'], [{ d: 'b', n: 4 }, { d: 'zzz', n: 9 }])).toEqual([{ date: 'a', count: 0 }, { date: 'b', count: 4 }, { date: 'c', count: 0 }]);
  });
});
