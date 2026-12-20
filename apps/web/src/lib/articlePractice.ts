import { ApiError, apiRequest, getJson } from './api';
import { tzOffset, type Progress } from './progress';
import type { Reply } from '../components/PyqAnswer';

/**
 * Saving one answer exactly once.
 *
 * A signed-in answer is saved by `POST /practice/ca-attempts`, which has no idempotency key: sending it twice saves two rows.
 * A tap is sent once (the caller locks the options while it is in flight). If the request fails in a way that may still have
 * reached the server (no response, or a 5xx), the answer is "uncertain": before sending it again we read the student's recent
 * attempts and look for a new one for this question. If it is there, the answer was saved, so we only ask the server to check it
 * (a request that saves nothing). Only when nothing new is there is it sent again, once more.
 * A 4xx means the server refused it and saved nothing, so that case is not uncertain.
 */
export type RecentAttempt = Progress['recent'][number];

/** The saved-attempt ids for a question that were already known before the answer was sent. */
export const knownAttemptIds = (recent: RecentAttempt[] | undefined, questionId: string) => new Set((recent ?? []).filter((row) => row.question.id === `ca:${questionId}`).map((row) => row.id));

/** True when a failed save may still have been stored: no answer came back, or the server failed while handling it. */
export const isUncertain = (error: unknown) => !(error instanceof ApiError) || error.status === undefined || error.status >= 500;

/** An attempt for this question that was not there before: the earlier try did reach the server. */
export const savedSince = (recent: RecentAttempt[], questionId: string, known: Set<string>) => recent.some((row) => row.question.id === `ca:${questionId}` && !known.has(row.id));

/** Asks the server whether an answer is right. Saves nothing. */
export async function checkCaAnswer(questionId: string, label: string): Promise<Reply> {
  return (await apiRequest<Reply>('/practice/ca-check', { method: 'POST', body: JSON.stringify({ questionId, label }) })).data;
}

export type Retry = {
  /** Sends the answer and saves it (or only checks it, for a visitor). */
  submit: (questionId: string, label: string) => Promise<Reply>;
  /** Checks the answer without saving. */
  check: (questionId: string, label: string) => Promise<Reply>;
  /** The student's recent attempts, read fresh. */
  recent: () => Promise<RecentAttempt[]>;
};
const live: Retry = { submit: (id, label) => import('./practiceSession').then((m) => m.submitCaAnswer(id, label)), check: checkCaAnswer, recent: async () => (await getJson<Progress>(`/practice/progress?tzOffset=${tzOffset()}`)).recent };

/** Sends the same answer again after an uncertain failure, without ever saving it twice. */
export async function retryAnswer(questionId: string, label: string, known: Set<string>, deps: Retry = live): Promise<{ reply: Reply; resent: boolean }> {
  const saved = savedSince(await deps.recent(), questionId, known);
  if (saved) return { reply: await deps.check(questionId, label), resent: false };
  return { reply: await deps.submit(questionId, label), resent: true };
}
/** What one question remembers between its tries. */
export type Tracker = { known?: Set<string>; uncertain: boolean };
export const newTracker = (): Tracker => ({ uncertain: false });

/**
 * Sends one answer and saves it once. A visitor's answer is only checked.
 * For a signed-in student the attempts already saved are read first; if the send then fails without a clear refusal, the next call
 * checks whether it was saved before it sends anything again.
 */
export async function answerOnce(questionId: string, label: string, tracker: Tracker, signedIn: boolean, deps: Retry = live): Promise<Reply> {
  if (!signedIn) return deps.check(questionId, label);
  try {
    if (tracker.uncertain) {
      const { reply } = await retryAnswer(questionId, label, tracker.known ?? new Set(), deps);
      tracker.uncertain = false;
      return reply;
    }
    tracker.known = knownAttemptIds(await deps.recent(), questionId);
    tracker.uncertain = true;
    const reply = await deps.submit(questionId, label);
    tracker.uncertain = false;
    return reply;
  } catch (error) {
    if (!isUncertain(error)) tracker.uncertain = false;
    throw error;
  }
}
