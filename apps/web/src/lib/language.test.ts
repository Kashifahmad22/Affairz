import { describe, expect, it } from 'vitest';
import { LANGUAGE_KEY, applyDocumentLanguage, bootstrapLanguage, parseLanguage, pick, pickOptions, readStoredLanguage, resolveLanguage, storeLanguage } from './language';

const memory = (initial: Record<string, string> = {}) => { const data = { ...initial }; return { data, getItem: (k: string) => data[k] ?? null, setItem: (k: string, v: string) => { data[k] = v; } }; };

describe('pick', () => {
  it('returns English in English mode', () => { expect(pick('en', 'Hello', 'नमस्ते')).toEqual({ text: 'Hello', lang: 'en', fellBack: false }); });
  it('returns Hindi in Hindi mode when present', () => { expect(pick('hi', 'Hello', 'नमस्ते')).toEqual({ text: 'नमस्ते', lang: 'hi', fellBack: false }); });
  it.each([[undefined], [null], [''], ['   ']])('falls back to English, flagged, when Hindi is %j', (hi) => { expect(pick('hi', 'Hello', hi)).toEqual({ text: 'Hello', lang: 'en', fellBack: true }); });
  it('never returns empty when only Hindi exists in English mode', () => { expect(pick('en', '', 'नमस्ते')).toEqual({ text: 'नमस्ते', lang: 'hi', fellBack: true }); });
  it('returns empty text only when both are missing', () => { expect(pick('hi', null, null).text).toBe(''); expect(pick('hi', null, null).fellBack).toBe(false); });
});

describe('pickOptions', () => {
  it('falls back per option, not per question', () => {
    const picked = pickOptions('hi', [{ textEn: 'A', textHi: 'क' }, { textEn: 'B' }, { textEn: 'C', textHi: '' }]);
    expect(picked.map((o) => [o.picked.text, o.picked.fellBack])).toEqual([['क', false], ['B', true], ['C', true]]);
  });
});

describe('language choice', () => {
  it('parses only supported codes', () => { expect(parseLanguage('HI')).toBe('hi'); expect(parseLanguage('en')).toBe('en'); expect(parseLanguage('fr')).toBeNull(); expect(parseLanguage(undefined)).toBeNull(); });
  it('persists and reads back', () => { const s = memory(); expect(readStoredLanguage(s)).toBeNull(); storeLanguage('hi', s); expect(s.data[LANGUAGE_KEY]).toBe('hi'); expect(readStoredLanguage(s)).toBe('hi'); });
  it('ignores a corrupt stored value', () => { expect(readStoredLanguage(memory({ [LANGUAGE_KEY]: 'klingon' }))).toBeNull(); });
  it('survives a storage that throws', () => { const broken = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('denied'); } }; expect(readStoredLanguage(broken)).toBeNull(); expect(() => storeLanguage('hi', broken)).not.toThrow(); });
  it('precedence: explicit local choice > account preference > English', () => {
    expect(resolveLanguage('en', 'HI')).toBe('en');
    expect(resolveLanguage('hi', 'EN')).toBe('hi');
    expect(resolveLanguage(null, 'HI')).toBe('hi');
    expect(resolveLanguage(null, 'EN')).toBe('en');
    expect(resolveLanguage(null, undefined)).toBe('en');
  });
});

describe('document language', () => {
  it('sets <html lang> synchronously', () => { const doc = { documentElement: { lang: 'en' } }; applyDocumentLanguage('hi', doc); expect(doc.documentElement.lang).toBe('hi'); applyDocumentLanguage('en', doc); expect(doc.documentElement.lang).toBe('en'); });
  it('bootstrap applies the stored language before first render', () => {
    const doc = { documentElement: { lang: 'en' } };
    expect(bootstrapLanguage(memory({ [LANGUAGE_KEY]: 'hi' }), doc)).toBe('hi');
    expect(doc.documentElement.lang).toBe('hi');
  });
  it('bootstrap defaults to English with nothing stored', () => { const doc = { documentElement: { lang: 'hi' } }; expect(bootstrapLanguage(memory(), doc)).toBe('en'); expect(doc.documentElement.lang).toBe('en'); });
});
