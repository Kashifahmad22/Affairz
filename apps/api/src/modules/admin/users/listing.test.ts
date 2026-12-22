import { describe, expect, it } from 'vitest';
import { decodeCursor, encodeCursor, maskEmail, parseLimit, parseNeverAnswered, parseSearch } from './listing';

describe('parseLimit', () => {
  it('defaults to 50 and accepts 1 to 100', () => {
    expect(parseLimit(undefined)).toBe(50); expect(parseLimit('1')).toBe(1); expect(parseLimit('100')).toBe(100);
  });
  it('refuses 0, 101, fractions, text and repeats', () => {
    for (const bad of ['0', '101', '2.5', 'x', '', '-1', ['5', '6']]) expect(parseLimit(bad)).toEqual({ error: expect.any(String) });
  });
});

describe('cursor', () => {
  const at = new Date('2026-12-22T10:30:00.123Z'); const id = '0b4e9d0e-1f5f-4a50-8f0d-7b1c9f9a0001';
  it('round-trips a position', () => { expect(decodeCursor(encodeCursor({ at, id }))).toEqual({ at, id }); });
  it('rejects anything we did not make', () => {
    const forged = (v: unknown) => Buffer.from(JSON.stringify(v)).toString('base64url');
    for (const bad of [undefined, '', 'abc', 'a'.repeat(300), forged({ t: 'nope', id }), forged({ t: at.toISOString(), id: 'not-a-uuid' }), forged({ t: at.toISOString() }), forged({ t: '2026-12-22', id }), ['x']]) expect(decodeCursor(bad)).toBeNull();
  });
});

describe('maskEmail', () => {
  it('keeps the first letter and the domain', () => { expect(maskEmail('kashif@example.com')).toBe('k***@example.com'); });
  it('never returns an address it cannot mask safely', () => { expect(maskEmail('nodomain')).toBe('***'); expect(maskEmail('@x.com')).toBe('***'); expect(maskEmail('')).toBe('***'); });
});

describe('parseSearch', () => {
  it('treats a missing or blank term as no search', () => { expect(parseSearch(undefined)).toBe(''); expect(parseSearch('')).toBe(''); expect(parseSearch('   ')).toBe(''); });
  it('refuses 1 or 2 characters after trimming, and a repeated parameter', () => {
    for (const bad of ['a', 'ab', ' a ', ' ab ', ['abc', 'def']]) expect(parseSearch(bad)).toEqual({ error: expect.any(String) });
  });
  it('accepts 3 or more characters, trimmed and cut to 80', () => {
    expect(parseSearch('  abc ')).toBe('abc'); expect(parseSearch('x'.repeat(200))).toBe('x'.repeat(80));
  });
});

describe('parseNeverAnswered', () => {
  it('is off unless asked for, and only true or false are accepted', () => {
    expect(parseNeverAnswered(undefined)).toBe(false); expect(parseNeverAnswered('false')).toBe(false); expect(parseNeverAnswered('true')).toBe(true);
    for (const bad of ['1', 'yes', '', ['true']]) expect(parseNeverAnswered(bad)).toEqual({ error: expect.any(String) });
  });
});
