import { beforeEach, describe, expect, it, vi } from 'vitest';
import { REVISE_COUNT, isCleared, loadCleared, markCleared, mistakeKey, mistakesQuery, parseFilters, visibleMistakes, type MistakeItem } from './mistakes';

const item = (id: string, lastAttemptAt: string, kind: 'PYQ' | 'CA' = 'PYQ'): MistakeItem => ({ kind, outcome: 'wrong', lastAttemptAt, wrongCount: 1, attemptCount: 1, question: { id, questionEn: 'Q', options: [] } });
beforeEach(() => localStorage.clear());

describe('filters and query', () => {
  it('reads known values from the URL and ignores the rest', () => {
    expect(parseFilters(new URLSearchParams('kind=CA&outcome=skipped&subjectId=3f2b8a52-1c9e-4d57-9b9b-0a3f1c2d4e5f'))).toEqual({ kind: 'CA', outcome: 'skipped', subjectId: '3f2b8a52-1c9e-4d57-9b9b-0a3f1c2d4e5f' });
    expect(parseFilters(new URLSearchParams('kind=x&outcome=y&subjectId=nope'))).toEqual({ kind: '', outcome: '', subjectId: '' });
  });
  it('builds the API query from the filters and cursor', () => {
    expect(mistakesQuery({ kind: '', outcome: '', subjectId: '' })).toBe('limit=50');
    expect(mistakesQuery({ kind: 'PYQ', outcome: 'wrong', subjectId: 'abc' }, 'cur')).toBe('limit=50&kind=PYQ&outcome=wrong&subjectId=abc&cursor=cur');
  });
  it('asks ten questions in one pass', () => expect(REVISE_COUNT).toBe(10));
});

describe('cleared on this device', () => {
  it('hides a question cleared after its last saved attempt, and shows it again after a newer attempt', () => {
    const a = item('a', '2026-12-01T10:00:00.000Z');
    expect(markCleared(mistakeKey(a), new Date('2026-12-02T10:00:00.000Z'))).toBe(true);
    expect(isCleared(loadCleared(), a)).toBe(true);
    expect(visibleMistakes([a, item('b', '2026-12-01T10:00:00.000Z')], loadCleared()).map((i) => i.question.id)).toEqual(['b']);
    expect(isCleared(loadCleared(), { ...a, lastAttemptAt: '2026-12-03T10:00:00.000Z' })).toBe(false);
  });
  it('keeps past and current-affairs questions with the same id apart', () => {
    markCleared('PYQ:x', new Date('2026-12-02T00:00:00.000Z'));
    expect(isCleared(loadCleared(), item('x', '2026-12-01T00:00:00.000Z', 'CA'))).toBe(false);
  });
  it('treats damaged storage as empty and reports a refused write', () => {
    localStorage.setItem('affairz_revised_mistakes', '{broken'); expect(loadCleared()).toEqual({});
    localStorage.setItem('affairz_revised_mistakes', JSON.stringify({ 'PYQ:a': 'not a date', 'PYQ:b': 5, 'PYQ:c': '2026-12-02T00:00:00.000Z' })); expect(Object.keys(loadCleared())).toEqual(['PYQ:c']);
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => { throw new Error('full'); } });
    try { expect(markCleared('PYQ:z')).toBe(false); expect(loadCleared()).toEqual({}); } finally { vi.unstubAllGlobals(); }
  });
});
