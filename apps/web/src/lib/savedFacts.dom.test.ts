import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SAVED_FACTS_LIMIT, addSavedFact, isFactSaved, loadSavedFacts, removeSavedFact, savedFactCards } from './savedFacts';

const fact = (i: number, text = `Fact ${i}`) => ({ articleId: `art${i}`, index: 0, headline: `Headline ${i}`, subject: 'Polity', text });
beforeEach(() => localStorage.clear());

describe('saved facts store', () => {
  it('adds newest first, ignores a duplicate, and removes', () => {
    expect(addSavedFact(fact(1), new Date('2026-12-01T00:00:00Z'))).toBe('saved'); expect(addSavedFact(fact(2))).toBe('saved'); expect(addSavedFact(fact(1))).toBe('saved');
    expect(loadSavedFacts().map((f) => f.articleId)).toEqual(['art2', 'art1']);
    expect(isFactSaved(loadSavedFacts(), { articleId: 'art1', index: 0 })).toBe(true);
    expect(removeSavedFact({ articleId: 'art1', index: 0 })).toBe('removed'); expect(loadSavedFacts().map((f) => f.articleId)).toEqual(['art2']);
  });
  it('survives a reload (state is read back from storage)', () => { addSavedFact(fact(1)); expect(JSON.parse(localStorage.getItem('affairz_saved_facts')!)).toHaveLength(1); expect(loadSavedFacts()[0]).toMatchObject({ articleId: 'art1', text: 'Fact 1' }); });
  it('stops at the limit and says so', () => {
    localStorage.setItem('affairz_saved_facts', JSON.stringify(Array.from({ length: SAVED_FACTS_LIMIT }, (_, i) => ({ ...fact(i), savedAt: '2026-12-01T00:00:00Z' }))));
    expect(addSavedFact(fact(9999))).toBe('full'); expect(loadSavedFacts()).toHaveLength(SAVED_FACTS_LIMIT);
  });
  it('reports blocked storage instead of failing silently', () => {
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => { throw new Error('blocked'); } });
    try { expect(addSavedFact(fact(1))).toBe('blocked'); expect(removeSavedFact({ articleId: 'art1', index: 0 })).toBe('blocked'); } finally { vi.unstubAllGlobals(); }
  });
  it('treats damaged storage and malformed entries as empty', () => {
    localStorage.setItem('affairz_saved_facts', '{nope'); expect(loadSavedFacts()).toEqual([]);
    localStorage.setItem('affairz_saved_facts', JSON.stringify([{ articleId: 1 }, 'x', { ...fact(1), savedAt: '2026-12-01T00:00:00Z' }])); expect(loadSavedFacts()).toHaveLength(1);
  });
});

describe('saved fact cards', () => {
  const saved = [{ ...fact(1, 'Cost is 10,000 crore'), savedAt: 'x' }];
  const live = (facts: unknown) => [{ id: 'art1', headlineEn: 'H', summaryEn: 'S', importantFacts: facts, subjects: [] }];
  it('shows the stored text, with the same id the flashcard marks use', () => {
    const [card] = savedFactCards(saved, live(['Cost is 10,000 crore']));
    expect(card).toMatchObject({ id: 'art1:0', front: 'Headline 1', back: 'Cost is 10,000 crore', changed: false });
  });
  it('flags a card whose live fact changed or disappeared, but not when the article is not loaded', () => {
    expect(savedFactCards(saved, live(['Cost is 12,000 crore']))[0]).toMatchObject({ back: 'Cost is 10,000 crore', changed: true });
    expect(savedFactCards(saved, live([]))[0]!.changed).toBe(true);
    expect(savedFactCards(saved, undefined)[0]!.changed).toBe(false);
    expect(savedFactCards(saved, [])[0]!.changed).toBe(false);
  });
});
