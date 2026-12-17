import { describe, expect, it } from 'vitest';
import { buildCards, groupBySubject, orderDeck, progressBySubject, type StudyArticle } from './study';

const article = (id: string, subject: string, importantFacts?: unknown): StudyArticle => ({ id, headlineEn: `H${id}`, summaryEn: `S${id}`, importantFacts, subjects: subject ? [{ subject: { id: subject, nameEn: subject } }] : [] });

describe('study helpers', () => {
  it('makes one card per fact, or one from the summary when there are no facts', () => {
    const cards = buildCards([article('1', 'Polity', ['a', ' ', 'b']), article('2', 'Economy', []), article('3', '', null)]);
    expect(cards.map((c) => c.id)).toEqual(['1:0', '1:1', '2:0', '3:0']);
    expect(cards[0]).toMatchObject({ front: 'H1 (1 of 2)', back: 'a', subject: 'Polity' });
    expect(cards[2]).toMatchObject({ front: 'H2', back: 'S2' });
    expect(cards[3]!.subject).toBe('General');
  });
  it('puts weak and new cards before known ones and can hide known', () => {
    const cards = buildCards([article('1', 'P', ['a', 'b', 'c'])]);
    const marks = { '1:0': 'known', '1:2': 'again' } as const;
    expect(orderDeck(cards, { ...marks }, false).map((c) => c.id)).toEqual(['1:2', '1:1', '1:0']);
    expect(orderDeck(cards, { ...marks }, true).map((c) => c.id)).toEqual(['1:2', '1:1']);
  });
  it('groups notes by subject alphabetically', () => {
    expect(groupBySubject([article('1', 'Polity'), article('2', 'Economy'), article('3', 'Polity')]).map((g) => [g.subject, g.articles.length])).toEqual([['Economy', 1], ['Polity', 2]]);
  });
  it('ranks subjects with the most cards marked for practice first', () => {
    const cards = buildCards([article('1', 'Polity', ['a', 'b']), article('2', 'Economy', ['c', 'd', 'e'])]);
    const rows = progressBySubject(cards, { '1:0': 'known', '2:0': 'again', '2:1': 'again', '2:2': 'known' });
    expect(rows.map((r) => [r.subject, r.known, r.again, r.unseen])).toEqual([['Economy', 1, 2, 0], ['Polity', 1, 0, 1]]);
  });
});
