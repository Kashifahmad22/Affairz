import { describe, expect, it, vi } from 'vitest';
import { ApiError } from './api';
import { answerOnce, isUncertain, knownAttemptIds, newTracker, retryAnswer, savedSince, type RecentAttempt, type Retry } from './articlePractice';
import type { Reply } from '../components/PyqAnswer';

const reply = (extra: Partial<Reply> = {}): Reply => ({ isCorrect: true, outcome: 'correct', points: 1, correctOptionId: 'B', explanationEn: 'why', ...extra });
const attempt = (id: string, questionId: string): RecentAttempt => ({ id, at: '2026-12-20T10:00:00.000Z', mode: 'PRACTICE', outcome: 'wrong', points: 0, question: { id: `ca:${questionId}`, kind: 'CA', text: 't', year: 2026 } });
const deps = (recent: RecentAttempt[]): Retry & { submit: ReturnType<typeof vi.fn>; check: ReturnType<typeof vi.fn> } => ({ submit: vi.fn(async () => reply()), check: vi.fn(async () => reply({ points: 0 })), recent: async () => recent });

describe('isUncertain', () => {
  it('treats a lost response and a server failure as uncertain, and a refusal as certain', () => {
    expect(isUncertain(new TypeError('Failed to fetch'))).toBe(true);
    expect(isUncertain(new ApiError('boom', undefined, 500))).toBe(true);
    expect(isUncertain(new ApiError('boom', undefined, 503))).toBe(true);
    expect(isUncertain(new ApiError('bad option', undefined, 400))).toBe(false);
    expect(isUncertain(new ApiError('not found', undefined, 404))).toBe(false);
  });
});

describe('known and new attempts', () => {
  it('only counts attempts for this question', () => {
    const recent = [attempt('a1', 'q1'), attempt('a2', 'q2')];
    expect([...knownAttemptIds(recent, 'q1')]).toEqual(['a1']);
    expect(knownAttemptIds(undefined, 'q1').size).toBe(0);
  });
  it('sees a saved answer only when it is new', () => {
    const known = new Set(['a1']);
    expect(savedSince([attempt('a1', 'q1')], 'q1', known)).toBe(false);
    expect(savedSince([attempt('a1', 'q1'), attempt('a9', 'q1')], 'q1', known)).toBe(true);
    expect(savedSince([attempt('a9', 'q2')], 'q1', known)).toBe(false);
  });
});

describe('retryAnswer', () => {
  it('does not save again when the earlier try did reach the server: it only checks', async () => {
    const d = deps([attempt('a9', 'q1')]);
    const result = await retryAnswer('q1', 'B', new Set(), d);
    expect(result.resent).toBe(false);
    expect(d.submit).not.toHaveBeenCalled();
    expect(d.check).toHaveBeenCalledWith('q1', 'B');
  });
  it('sends it once more when nothing new was saved', async () => {
    const d = deps([attempt('a1', 'q1')]);
    const result = await retryAnswer('q1', 'B', new Set(['a1']), d);
    expect(result.resent).toBe(true);
    expect(d.submit).toHaveBeenCalledTimes(1);
    expect(d.check).not.toHaveBeenCalled();
  });
  it('an earlier answer to the same question is not mistaken for the lost one', async () => {
    const d = deps([attempt('old', 'q1')]);
    await retryAnswer('q1', 'A', new Set(['old']), d);
    expect(d.submit).toHaveBeenCalledTimes(1);
  });
  it('lets a failure of the check itself reach the caller, and never saves in that case', async () => {
    const d = deps([attempt('a9', 'q1')]);
    d.check.mockRejectedValueOnce(new TypeError('offline'));
    await expect(retryAnswer('q1', 'B', new Set(), d)).rejects.toThrow('offline');
    expect(d.submit).not.toHaveBeenCalled();
  });
});

describe('answerOnce', () => {
  it('only checks a visitor\'s answer', async () => {
    const d = deps([]);
    await answerOnce('q1', 'B', newTracker(), false, d);
    expect(d.check).toHaveBeenCalledTimes(1);
    expect(d.submit).not.toHaveBeenCalled();
  });
  it('saves a signed-in answer once', async () => {
    const d = deps([attempt('a1', 'q1')]);
    const tracker = newTracker();
    await answerOnce('q1', 'B', tracker, true, d);
    expect(d.submit).toHaveBeenCalledTimes(1);
    expect(tracker.uncertain).toBe(false);
  });
  it('after a lost response that was in fact saved, a retry saves nothing more', async () => {
    const recent: RecentAttempt[] = [];
    const d = { ...deps(recent) };
    d.submit.mockImplementationOnce(async () => { recent.push(attempt('new', 'q1')); throw new TypeError('Failed to fetch'); });
    const tracker = newTracker();
    await expect(answerOnce('q1', 'B', tracker, true, d)).rejects.toThrow();
    expect(tracker.uncertain).toBe(true);
    await answerOnce('q1', 'B', tracker, true, d);
    expect(d.submit).toHaveBeenCalledTimes(1);
    expect(d.check).toHaveBeenCalledTimes(1);
    expect(tracker.uncertain).toBe(false);
  });
  it('after a lost request that never arrived, a retry sends it once more', async () => {
    const d = deps([]);
    d.submit.mockRejectedValueOnce(new ApiError('down', undefined, 503));
    const tracker = newTracker();
    await expect(answerOnce('q1', 'B', tracker, true, d)).rejects.toThrow();
    await answerOnce('q1', 'B', tracker, true, d);
    expect(d.submit).toHaveBeenCalledTimes(2);
  });
  it('a refusal is not uncertain, so the next try starts fresh', async () => {
    const d = deps([]);
    d.submit.mockRejectedValueOnce(new ApiError('bad', undefined, 400));
    const tracker = newTracker();
    await expect(answerOnce('q1', 'B', tracker, true, d)).rejects.toThrow();
    expect(tracker.uncertain).toBe(false);
  });
  it('sends nothing when the attempts cannot be read first', async () => {
    const d = { ...deps([]), recent: vi.fn(async () => { throw new TypeError('offline'); }) };
    await expect(answerOnce('q1', 'B', newTracker(), true, d)).rejects.toThrow();
    expect(d.submit).not.toHaveBeenCalled();
  });
});
