import { describe, expect, it } from 'vitest';
import { mixedSplit, shuffled } from './sessionPlan';

describe('practice session plan', () => {
  it('splits a mixed set evenly, with the odd question from past papers', () => {
    expect(mixedSplit(10, 100, 100)).toEqual({ pyq: 5, ca: 5 });
    expect(mixedSplit(5, 100, 100)).toEqual({ pyq: 3, ca: 2 });
  });
  it('fills from the other source when one runs short, and never asks for more than exists', () => {
    expect(mixedSplit(10, 100, 2)).toEqual({ pyq: 8, ca: 2 });
    expect(mixedSplit(10, 1, 100)).toEqual({ pyq: 1, ca: 9 });
    expect(mixedSplit(10, 3, 4)).toEqual({ pyq: 3, ca: 4 });
    expect(mixedSplit(10, 0, 0)).toEqual({ pyq: 0, ca: 0 });
    expect(mixedSplit(0, 5, 5)).toEqual({ pyq: 0, ca: 0 });
  });
  it('shuffles a copy without losing or repeating anything', () => {
    const input = [1, 2, 3, 4, 5, 6];
    const out = shuffled(input, () => 0.3);
    expect(out).not.toBe(input);
    expect([...out].sort()).toEqual(input);
    expect(input).toEqual([1, 2, 3, 4, 5, 6]);
  });
});
