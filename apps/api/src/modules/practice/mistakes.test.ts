import { describe, expect, it } from 'vitest';
import { decodeCursor, encodeCursor, openMistakes, pageOf, sortCandidates, type AttemptInput, type Candidate } from './mistakes';

const at = (minutes: number) => new Date(Date.UTC(2090, 0, 1, 0, minutes));
const a = (id: string, questionId: string, minutes: number, selected: string | null, isCorrect: boolean | null): AttemptInput => ({ id, createdAt: at(minutes), questionId, selected, isCorrect });
const ids = (list: Candidate[]) => list.map((item) => `${item.kind}:${item.questionId}`);

describe('openMistakes', () => {
  it('keeps a question whose latest attempt is wrong or skipped, and drops one whose latest is right', () => {
    const rows = [a('1', 'q1', 1, 'x', false), a('2', 'q1', 2, 'y', true), a('3', 'q2', 1, 'x', true), a('4', 'q2', 2, 'y', false), a('5', 'q3', 1, null, null)];
    expect(openMistakes('PYQ', rows).map((m) => [m.questionId, m.outcome]).sort()).toEqual([['q2', 'wrong'], ['q3', 'skipped']]);
  });
  it('counts wrong and total attempts and reports the latest attempt time', () => {
    const [m] = openMistakes('CA', [a('1', 'q', 1, 'x', false), a('2', 'q', 2, null, null), a('3', 'q', 3, 'z', false)]);
    expect(m).toMatchObject({ kind: 'CA', outcome: 'wrong', wrongCount: 2, attemptCount: 3 });
    expect(m!.lastAttemptAt).toEqual(at(3));
  });
  it('never treats an answer with no answer key (unscored) as a mistake, even after a wrong answer', () => {
    expect(openMistakes('PYQ', [a('1', 'q', 1, 'x', false), a('2', 'q', 2, 'y', null)])).toEqual([]);
  });
  it('is independent of the order the rows arrive in', () => {
    const rows = [a('1', 'q', 1, 'x', true), a('2', 'q', 2, 'y', false), a('3', 'q', 3, null, null)];
    expect(openMistakes('PYQ', rows)).toEqual(openMistakes('PYQ', [...rows].reverse()));
  });
  it('breaks a tie between two attempts of one question at the same instant by the larger attempt id', () => {
    const wrongLast = openMistakes('PYQ', [a('aaaa', 'q', 5, 'x', true), a('bbbb', 'q', 5, 'y', false)]);
    expect(wrongLast.map((m) => m.outcome)).toEqual(['wrong']);
    expect(openMistakes('PYQ', [a('aaaa', 'q', 5, 'x', false), a('bbbb', 'q', 5, 'y', true)])).toEqual([]);
    expect(openMistakes('PYQ', [a('bbbb', 'q', 5, 'y', true), a('aaaa', 'q', 5, 'x', false)])).toEqual([]);
  });
});

describe('list order and paging', () => {
  const mk = (kind: 'PYQ' | 'CA', questionId: string, minutes: number): Candidate => ({ kind, questionId, outcome: 'wrong', lastAttemptAt: at(minutes), wrongCount: 1, attemptCount: 1 });
  it('orders by latest attempt, then past questions before current affairs, then question id', () => {
    const list = [mk('CA', 'a', 5), mk('PYQ', 'z', 5), mk('PYQ', 'b', 5), mk('CA', 'b', 9), mk('PYQ', 'a', 1)];
    expect(ids(sortCandidates(list))).toEqual(['CA:b', 'PYQ:b', 'PYQ:z', 'CA:a', 'PYQ:a']);
    expect(ids(sortCandidates([...list].reverse()))).toEqual(ids(sortCandidates(list)));
  });
  it('pages through ties without repeating or skipping anything, whatever the page size', () => {
    const list = sortCandidates([mk('CA', 'a', 5), mk('PYQ', 'z', 5), mk('PYQ', 'b', 5), mk('CA', 'b', 5), mk('PYQ', 'a', 5), mk('CA', 'c', 2)]);
    for (const size of [1, 2, 3, 4, 10]) {
      const seen: string[] = []; let cursor = null as ReturnType<typeof decodeCursor>;
      for (let guard = 0; guard < 20; guard++) { const page = pageOf(list, cursor, size); seen.push(...ids(page.items)); if (!page.nextCursor) break; cursor = decodeCursor(page.nextCursor); }
      expect(seen, `page size ${size}`).toEqual(ids(list));
    }
  });
  it('sets no next cursor on the last page, including when the list ends exactly on a page boundary', () => {
    const list = sortCandidates([mk('PYQ', 'a', 3), mk('PYQ', 'b', 2)]);
    expect(pageOf(list, null, 2).nextCursor).toBeNull();
    expect(pageOf(list, null, 1).nextCursor).not.toBeNull();
  });
  it('round-trips a cursor and rejects a malformed one', () => {
    const item = mk('CA', 'abc', 7);
    expect(decodeCursor(encodeCursor(item))).toEqual({ t: at(7).getTime(), k: 'CA', i: 'abc' });
    for (const bad of ['', 'not-base64-json', Buffer.from('{"t":"x","k":"PYQ","i":"a"}').toString('base64url'), Buffer.from('{"t":1,"k":"XX","i":"a"}').toString('base64url')]) expect(decodeCursor(bad)).toBeNull();
  });
});
