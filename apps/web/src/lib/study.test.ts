import { describe, expect, it } from 'vitest';
import { buildCards, groupBySubject, orderDeck, progressBySubject, streakStats, type StudyArticle } from './study';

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
  it('counts the current streak from today or yesterday, and the best run', () => {
    expect(streakStats(['2026-12-15', '2026-12-16', '2026-12-17'], '2026-12-17')).toEqual({ current: 3, best: 3, studiedToday: true });
    expect(streakStats(['2026-12-15', '2026-12-16'], '2026-12-17')).toEqual({ current: 2, best: 2, studiedToday: false });
    expect(streakStats(['2026-12-10', '2026-12-11', '2026-12-12', '2026-12-16'], '2026-12-17')).toEqual({ current: 1, best: 3, studiedToday: false });
    expect(streakStats(['2026-12-01'], '2026-12-17')).toEqual({ current: 0, best: 1, studiedToday: false });
    expect(streakStats([], '2026-12-17')).toEqual({ current: 0, best: 0, studiedToday: false });
    expect(streakStats(['2026-12-31', '2027-01-01'], '2027-01-01').current).toBe(2);
  });

  it('takes the first subject the server sends and keeps saved marks keyed by article and fact, not by subject', () => {
    const tags = (...names: string[]) => names.map((nameEn) => ({ subject: { id: nameEn, nameEn } }));
    const before: StudyArticle = { id: '9', headlineEn: 'H9', summaryEn: 'S9', importantFacts: ['a', 'b'], subjects: tags('Zulu', 'Alpha') };
    const after: StudyArticle = { ...before, subjects: tags('Alpha', 'Zulu') };
    const marks = { '9:0': 'known', '9:1': 'again' } as const;
    expect(buildCards([before]).map((c) => c.subject)).toEqual(['Zulu', 'Zulu']); expect(buildCards([after]).map((c) => c.subject)).toEqual(['Alpha', 'Alpha']);
    expect(buildCards([before]).map((c) => c.id)).toEqual(buildCards([after]).map((c) => c.id));
    expect(orderDeck(buildCards([after]), marks, false).map((c) => c.id)).toEqual(orderDeck(buildCards([before]), marks, false).map((c) => c.id));
    expect(groupBySubject([after]).map((g) => g.subject)).toEqual(['Alpha']);
  });
});
