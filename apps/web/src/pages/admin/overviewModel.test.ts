import { describe, expect, it } from 'vitest';
import { ageText, dayDiff, dayOfInstant, sectionFromParam, shortDay } from './overviewModel';

describe('overview helpers', () => {
  it('counts whole calendar days between two dates, across a month end', () => {
    expect(dayDiff('2026-12-30', '2027-01-02')).toBe(3);
    expect(dayDiff('2026-12-22', '2026-12-22')).toBe(0);
  });
  it('words an age as today, yesterday or N days ago', () => {
    expect(ageText('2026-12-22', '2026-12-22')).toBe('today');
    expect(ageText('2026-12-21', '2026-12-22')).toBe('yesterday');
    expect(ageText('2026-12-15', '2026-12-22')).toBe('7 days ago');
    expect(ageText('2026-12-23', '2026-12-22')).toBe('today'); // never "-1 days ago"
  });
  it('cuts the day in Indian Standard Time, not UTC', () => {
    expect(dayOfInstant('2026-12-21T18:29:00Z')).toBe('2026-12-21');
    expect(dayOfInstant('2026-12-21T18:31:00Z')).toBe('2026-12-22');
  });
  it('shows a date as day and short month', () => { expect(shortDay('2026-12-21')).toBe('21 Dec'); });
  it('opens the named section and falls back to the first for anything unknown', () => {
    const keys = ['overview', 'news', 'pyq'] as const;
    expect(sectionFromParam('pyq', keys, 'overview')).toBe('pyq');
    expect(sectionFromParam('admin', keys, 'overview')).toBe('overview');
    expect(sectionFromParam(null, keys, 'overview')).toBe('overview');
    expect(sectionFromParam('__proto__', keys, 'overview')).toBe('overview');
  });
});
