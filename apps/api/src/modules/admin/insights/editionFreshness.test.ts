import { describe, expect, it } from 'vitest';
import { editionFreshness } from './editionFreshness';

describe('editionFreshness', () => {
  it('is "none" when nothing is published', () => { expect(editionFreshness(null, '2026-12-23')).toEqual({ state: 'none', daysBehind: null }); });
  it('is "today" for an edition dated today, or later', () => {
    expect(editionFreshness('2026-12-23', '2026-12-23')).toEqual({ state: 'today', daysBehind: 0 });
    expect(editionFreshness('2026-12-24', '2026-12-23')).toEqual({ state: 'today', daysBehind: 0 });
  });
  it('counts whole days behind, across a month and a year boundary', () => {
    expect(editionFreshness('2026-12-22', '2026-12-23')).toEqual({ state: 'behind', daysBehind: 1 });
    expect(editionFreshness('2026-12-20', '2026-12-23')).toEqual({ state: 'behind', daysBehind: 3 });
    expect(editionFreshness('2026-11-30', '2026-12-02')).toEqual({ state: 'behind', daysBehind: 2 });
    expect(editionFreshness('2025-12-31', '2026-01-01')).toEqual({ state: 'behind', daysBehind: 1 });
  });
});
