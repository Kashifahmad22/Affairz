import { describe, expect, it } from 'vitest';
import { applyFilter, dayMonthYear, dayOfMonth, isIsoDate, isPaperKey, longDate, monthOfDate, newsQuery, paperName, weekdayShort } from './editions';

describe('edition dates', () => {
  it('formats a day in UTC so it never drifts', () => {
    expect(longDate('2026-12-18')).toBe('Friday, 18 December 2026');
    expect(dayMonthYear('2026-01-05')).toBe('5 January 2026');
    expect(weekdayShort('2026-12-18')).toBe('Fri');
    expect(dayOfMonth('2026-12-08')).toBe('8');
    expect(monthOfDate('2026-12-18')).toBe('2026-12');
  });
  it('accepts only real calendar days', () => {
    expect(isIsoDate('2026-12-18')).toBe(true);
    expect(isIsoDate('2026-02-30')).toBe(false);
    expect(isIsoDate('18-12-2026')).toBe(false);
  });
  it('knows the newspapers', () => {
    expect(isPaperKey('the-hindu')).toBe(true);
    expect(isPaperKey('magazines')).toBe(false);
    expect(paperName('the-indian-express')).toBe('The Indian Express');
  });
});

describe('applyFilter', () => {
  const from = (query: string) => new URLSearchParams(query);
  it('picking a day also picks its month and resets the page', () => {
    expect(applyFilter(from('page=3&source=the-hindu'), 'date', '2026-12-18').toString()).toBe('source=the-hindu&date=2026-12-18&month=2026-12');
  });
  it('changing the month drops a day that is not in it, and keeps one that is', () => {
    expect(applyFilter(from('month=2026-12&date=2026-12-18'), 'month', '2026-11').get('date')).toBeNull();
    expect(applyFilter(from('month=2026-12&date=2026-12-18'), 'month', '2026-12').get('date')).toBe('2026-12-18');
    expect(applyFilter(from('month=2026-12&date=2026-12-18'), 'month', '').get('date')).toBeNull();
  });
  it('keeps the day when the paper changes, and clears a filter given an empty value', () => {
    const next = applyFilter(from('source=the-hindu&month=2026-12&date=2026-12-18'), 'source', 'the-indian-express');
    expect(next.get('source')).toBe('the-indian-express');
    expect(next.get('date')).toBe('2026-12-18');
    expect(applyFilter(next, 'source', '').has('source')).toBe(false);
  });
});

describe('newsQuery', () => {
  it('passes valid filters and drops malformed ones', () => {
    const q = newsQuery(new URLSearchParams('source=the-hindu&date=2026-12-18&month=2026-12&caType=SPORTS'), 2, 20);
    expect(Object.fromEntries(q)).toEqual({ page: '2', pageSize: '20', source: 'the-hindu', date: '2026-12-18', month: '2026-12', caType: 'SPORTS' });
    const bad = newsQuery(new URLSearchParams('date=2026-02-30&month=2026-13'), 1, 6);
    expect(bad.has('date')).toBe(false);
    expect(bad.has('month')).toBe(false);
  });
});
