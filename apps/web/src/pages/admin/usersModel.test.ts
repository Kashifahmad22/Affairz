import { describe, expect, it } from 'vitest';
import { answerCount, dayText, searchTooShort, shortId, usersPath } from './usersModel';

describe('users model', () => {
  it('adds the answers from both tables', () => { expect(answerCount({ answers: { pyq: 2, currentAffairs: 3 } })).toBe(5); });
  it('shows the India-time day and says "never" with no date', () => {
    expect(dayText('2026-12-21T19:00:00Z')).toBe('22 Dec 2026'); // 00:30 on the 22nd in India
    expect(dayText(null)).toBe('never');
  });
});

describe('users list request', () => {
  const none = { term: '', role: '' as const, neverAnswered: false };
  it('is just the path when nothing is filtered', () => { expect(usersPath(none)).toBe('/admin/users'); });
  it('adds only the filters that are set, trimmed and encoded', () => {
    expect(usersPath({ term: '  ab c ', role: 'STUDENT', neverAnswered: true })).toBe('/admin/users?q=ab+c&role=STUDENT&neverAnswered=true');
    expect(usersPath({ ...none, role: 'ADMIN' })).toBe('/admin/users?role=ADMIN');
    expect(usersPath(none, 'next page')).toBe('/admin/users?cursor=next+page');
  });
  it('waits for 3 characters before searching, and blank is not a search', () => {
    expect(searchTooShort('')).toBe(false); expect(searchTooShort('   ')).toBe(false); expect(searchTooShort('ab')).toBe(true); expect(searchTooShort(' ab ')).toBe(true); expect(searchTooShort('abc')).toBe(false);
  });
  it('shows the first 8 characters of an id', () => { expect(shortId('0b4e9d0e-1f5f-4a50-8f0d-7b1c9f9a0001')).toBe('0b4e9d0e'); });
});
