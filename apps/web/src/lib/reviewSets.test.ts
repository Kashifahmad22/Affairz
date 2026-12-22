import { describe, expect, it } from 'vitest';
import { reviewSets } from './reviewSets';

const r = (id: string, outcome: string) => ({ outcome, question: { id } });
const ids = (list: { question: { id: string } }[]) => list.map((x) => x.question.id);
const set = [r('a', 'correct'), r('b', 'wrong'), r('c', 'skipped'), r('d', 'correct'), r('e', 'wrong')];

describe('reviewSets', () => {
  it('puts exactly the wrong and skipped questions in mistakes, in order', () => {
    expect(ids(reviewSets(set, []).mistakes)).toEqual(['b', 'c', 'e']);
    expect(reviewSets(set, []).flagged).toEqual([]);
  });
  it('keeps a correct but flagged question out of mistakes and offers it as flagged', () => {
    const sets = reviewSets(set, ['a']);
    expect(ids(sets.mistakes)).toEqual(['b', 'c', 'e']);
    expect(ids(sets.flagged)).toEqual(['a']);
  });
  it('does not offer a wrong or skipped question as flagged too', () => {
    const sets = reviewSets(set, ['b', 'c', 'd']);
    expect(ids(sets.mistakes)).toEqual(['b', 'c', 'e']);
    expect(ids(sets.flagged)).toEqual(['d']);
  });
  it('has no flagged action when every flagged question is already a mistake', () => {
    expect(reviewSets(set, ['b', 'e']).flagged).toEqual([]);
  });
  it('ignores flags on questions that are not in the set', () => {
    expect(reviewSets(set, ['zzz']).flagged).toEqual([]);
  });
});
