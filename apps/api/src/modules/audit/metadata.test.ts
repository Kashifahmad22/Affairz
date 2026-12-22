import { describe, expect, it } from 'vitest';
import { cleanMetadata, fieldNames } from './metadata';

describe('cleanMetadata', () => {
  it('keeps ids, short codes, numbers, booleans and lists of them', () => {
    const input = { id: '0b4e9d0e-1f5f-4a50-8f0d-7b1c9f9a0001', status: 'PUBLISHED', count: 3, flag: true, none: null, fields: ['headlineEn', 'summaryEn'], ids: ['a-1', 'b_2'] };
    expect(cleanMetadata(input)).toEqual(input);
  });
  it('drops anything a person could have written: sentences, long text, HTML, e-mail, objects', () => {
    const cleaned = cleanMetadata({
      headline: 'The Prime Minister announced a new scheme', body: 'x'.repeat(65), html: '<b>hi</b>', email: 'a@b.test', nested: { a: 1 }, ok: 'DRAFT',
    });
    expect(cleaned).toEqual({ ok: 'DRAFT', dropped: ['body', 'email', 'headline', 'html', 'nested'] });
  });
  it('limits a list to 50 items and drops it if any item is not plain', () => {
    expect((cleanMetadata({ ids: Array.from({ length: 80 }, (_, i) => `id-${i}`) }) as { ids: string[] }).ids).toHaveLength(50);
    expect(cleanMetadata({ ids: ['ok', 'not ok because spaces'] })).toEqual({ dropped: ['ids'] });
  });
  it('returns null for nothing to record', () => { expect(cleanMetadata(undefined)).toBeNull(); expect(cleanMetadata({})).toBeNull(); });
});

describe('fieldNames', () => {
  it('lists the fields that were sent, not their values, in a stable order', () => {
    expect(fieldNames({ summaryEn: 'secret text', headlineEn: 'x', untouched: undefined })).toEqual(['headlineEn', 'summaryEn']);
  });
});
