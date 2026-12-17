import { describe, expect, it } from 'vitest';
import { parseSetup, setupQuery, summarize } from './practiceSession';

const params = (text: string) => new URLSearchParams(text);

describe('practice setup', () => {
  it('falls back to safe defaults for missing or malformed values', () => {
    expect(parseSetup(params(''))).toEqual({ source: 'MIXED', count: 10, year: '', month: '', subjectId: '', format: '', currentAffairs: false });
    expect(parseSetup(params('source=nope&count=7&year=20&month=2026-13&subjectId=x&format=BAD'))).toEqual(parseSetup(params('')));
  });
  it('reads a valid setup back from the address', () => {
    const id = '8aac94e2-d6b0-42ba-9e40-62f799657ec0';
    expect(parseSetup(params(`source=CA&count=20&month=2026-01&subjectId=${id}&format=CHRONOLOGY`))).toMatchObject({ source: 'CA', count: 20, month: '2026-01', subjectId: id, format: 'CHRONOLOGY' });
  });
  it('leaves out filters that do not apply to the chosen source', () => {
    const base = parseSetup(params('year=2021&month=2026-01&currentAffairs=true&format=SINGLE_CORRECT'));
    expect(setupQuery({ ...base, source: 'PYQ' })).toBe('source=PYQ&count=10&format=SINGLE_CORRECT&year=2021&currentAffairs=true');
    expect(setupQuery({ ...base, source: 'CA' })).toBe('source=CA&count=10&format=SINGLE_CORRECT&month=2026-01');
    expect(setupQuery({ ...base, source: 'MIXED' }, 20, ['a', 'ca:b'])).toBe('source=MIXED&count=20&format=SINGLE_CORRECT&year=2021&currentAffairs=true&month=2026-01&exclude=a%2Cca%3Ab');
  });
});

describe('practice summary', () => {
  it('adds up right, wrong and skipped answers and the points they earned', () => {
    const results = [{ outcome: 'correct', points: 1 }, { outcome: 'correct', points: 1 }, { outcome: 'wrong', points: 0 }, { outcome: 'skipped', points: 0 }, { outcome: 'unscored', points: 0 }] as const;
    expect(summarize([...results])).toEqual({ total: 5, correct: 2, wrong: 1, skipped: 1, unmarked: 1, points: 2, accuracy: 67 });
    expect(summarize([]).accuracy).toBe(0);
  });
});
