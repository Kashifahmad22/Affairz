import { describe, expect, it } from 'vitest';
import { freshnessNeedsAttention, freshnessText, type PaperFreshness } from './editionModel';

const row = (over: Partial<PaperFreshness>): PaperFreshness => ({ paper: 'The Hindu', latestPublishedDate: '2026-12-23', state: 'today', daysBehind: 0, ...over });

describe('freshnessText', () => {
  it('says "Published for today" when current', () => { expect(freshnessText(row({}))).toBe('Published for today'); });
  it('says today is not published yet for one day behind, with the last date', () => {
    expect(freshnessText(row({ state: 'behind', daysBehind: 1, latestPublishedDate: '2026-12-22' }))).toBe("Today's edition is not published yet. Latest published: 22 Dec");
  });
  it('counts the days when further behind', () => {
    expect(freshnessText(row({ state: 'behind', daysBehind: 3, latestPublishedDate: '2026-12-20' }))).toBe('No edition published for 3 days. Latest published: 20 Dec');
  });
  it('says nothing has been published when only drafts exist', () => {
    expect(freshnessText(row({ state: 'none', daysBehind: null, latestPublishedDate: null }))).toBe('No edition has been published yet');
  });
});

describe('freshnessNeedsAttention', () => {
  it('flags nothing published and two or more days behind, not today and not a single day', () => {
    expect(freshnessNeedsAttention(row({}))).toBe(false);
    expect(freshnessNeedsAttention(row({ state: 'behind', daysBehind: 1 }))).toBe(false);
    expect(freshnessNeedsAttention(row({ state: 'behind', daysBehind: 2 }))).toBe(true);
    expect(freshnessNeedsAttention(row({ state: 'none', daysBehind: null, latestPublishedDate: null }))).toBe(true);
  });
});
