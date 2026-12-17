import { describe, expect, it } from 'vitest';
import { monthLabel } from './months';

describe('monthLabel', () => {
  it('names a YYYY-MM month in full, without drifting a day in other time zones', () => {
    expect(monthLabel('2026-01')).toBe('January 2026');
    expect(monthLabel('2025-12')).toBe('December 2025');
  });
});
