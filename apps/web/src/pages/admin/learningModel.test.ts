import { describe, expect, it } from 'vitest';
import { cohortCells, percentText } from './learningModel';

describe('learning model', () => {
  it('prints a percent or a dash', () => { expect(percentText(67)).toBe('67%'); expect(percentText(0)).toBe('0%'); expect(percentText(null)).toBe('–'); });
  it('prints counts and a share for a shown cohort', () => {
    expect(cohortCells({ weekStart: '2026-12-14', status: 'ok', signedUp: 8, answeredLater: 3 }, 5)).toEqual({ signedUp: '8', answeredLater: '3', share: '38%' });
  });
  it('says why a cohort has no figures instead of printing a number', () => {
    expect(cohortCells({ weekStart: '2026-12-14', status: 'withheld', signedUp: null, answeredLater: null }, 5)).toEqual({ signedUp: 'Fewer than 5', answeredLater: 'Not shown', share: 'Not shown' });
    expect(cohortCells({ weekStart: '2026-12-21', status: 'too_recent', signedUp: 9, answeredLater: null }, 5)).toEqual({ signedUp: '9', answeredLater: 'Too early', share: 'Too early' });
  });
});
