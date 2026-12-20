import { ApiError, apiRequest } from './api';
import { isSignedIn } from './progress';
import type { Reply } from '../components/PyqAnswer';

export type Source = 'PYQ' | 'CA' | 'MIXED';
export const SOURCES: { value: Source; name: string; hint: string }[] = [
  { value: 'PYQ', name: 'Past questions', hint: 'Real UPPSC Prelims questions from earlier years' },
  { value: 'CA', name: 'Current affairs', hint: 'Questions written from the monthly magazines' },
  { value: 'MIXED', name: 'Mixed', hint: 'Both, shuffled together' },
];
export const COUNTS = [5, 10, 20, 30] as const;
export const FORMATS = ['SINGLE_CORRECT', 'MULTIPLE_STATEMENTS', 'ASSERTION_REASON', 'MATCH_FOLLOWING', 'CHRONOLOGY'] as const;

export type Setup = { source: Source; count: number; year: string; month: string; subjectId: string; format: string; currentAffairs: boolean };

/** Reads a practice setup from the page address, falling back to safe defaults for anything missing or malformed. */
export function parseSetup(params: URLSearchParams): Setup {
  const source = SOURCES.find((item) => item.value === params.get('source'))?.value ?? 'MIXED';
  const count = Number(params.get('count'));
  const year = params.get('year') ?? '';
  const month = params.get('month') ?? '';
  const subjectId = params.get('subjectId') ?? '';
  const format = params.get('format') ?? '';
  return {
    source,
    count: (COUNTS as readonly number[]).includes(count) ? count : 10,
    year: /^\d{4}$/.test(year) ? year : '',
    month: /^\d{4}-(0[1-9]|1[0-2])$/.test(month) ? month : '',
    subjectId: /^[0-9a-f-]{36}$/i.test(subjectId) ? subjectId : '',
    format: (FORMATS as readonly string[]).includes(format) ? format : '',
    currentAffairs: params.get('currentAffairs') === 'true',
  };
}

/** The API query for a setup. A filter that does not apply to the chosen source is left out, so it can never hide questions. */
export function setupQuery(setup: Setup, count: number = setup.count, exclude: string[] = []): string {
  const q = new URLSearchParams({ source: setup.source, count: String(count) });
  const past = setup.source !== 'CA'; const news = setup.source !== 'PYQ';
  if (setup.subjectId) q.set('subjectId', setup.subjectId);
  if (setup.format) q.set('format', setup.format);
  if (past && setup.year) q.set('year', setup.year);
  if (past && setup.currentAffairs) q.set('currentAffairs', 'true');
  if (news && setup.month) q.set('month', setup.month);
  if (exclude.length) q.set('exclude', exclude.join(','));
  return q.toString();
}

export type SessionQuestion = {
  kind: 'PYQ' | 'CA'; id: string; format: string; questionEn: string; options: { id: string; label: string; textEn: string }[]; subject: string | null;
  paper?: { year?: number; paperName?: string; answerKeyKind?: string };
  article?: { id: string; headlineEn: string; publishedAt: string };
};
export type SessionData = { available: { pyq: number; ca: number }; questions: SessionQuestion[] };
export type SessionResult = { question: SessionQuestion; outcome: Reply['outcome']; points: number; repeat: boolean; correctLabel: string | undefined };

/** Sends one current-affairs answer. Signed-in answers are saved (and count toward the streak); others are only checked. */
export async function submitCaAnswer(questionId: string, label: string | null): Promise<Reply> {
  const body = JSON.stringify({ questionId, label });
  if (isSignedIn()) {
    try { return (await apiRequest<Reply>('/practice/ca-attempts', { method: 'POST', body })).data; } catch (error) { if (!(error instanceof ApiError) || error.status !== 401) throw error; }
  }
  return (await apiRequest<Reply>('/practice/ca-check', { method: 'POST', body })).data;
}

/** Totals for the end-of-set summary. Accuracy is right answers out of right plus wrong; a skip is neither. */
export function summarize(results: Pick<SessionResult, 'outcome' | 'points'>[]) {
  const count = (outcome: Reply['outcome']) => results.filter((result) => result.outcome === outcome).length;
  const correct = count('correct'); const wrong = count('wrong');
  return { total: results.length, correct, wrong, skipped: count('skipped'), unmarked: count('unscored'), points: Math.round(results.reduce((sum, result) => sum + result.points, 0) * 1e6) / 1e6, accuracy: correct + wrong ? Math.round((correct / (correct + wrong)) * 100) : 0 };
}

/** Checks an answer without saving it (used by the review pass, so going over mistakes never changes anyone's progress). */
export async function checkOnly(kind: 'PYQ' | 'CA', questionId: string, optionId: string | null): Promise<Reply> {
  if (kind === 'CA') return (await apiRequest<Reply>('/practice/ca-check', { method: 'POST', body: JSON.stringify({ questionId, label: optionId }) })).data;
  return (await apiRequest<Reply>('/practice/check', { method: 'POST', body: JSON.stringify({ pyqQuestionId: questionId, selectedOptionId: optionId, mode: 'PRACTICE' }) })).data;
}
