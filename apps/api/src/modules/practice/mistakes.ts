import { prisma } from '../../lib/prisma';
import { practicePyqSelect, publishedNewsWhere } from '../../lib/publicProjections';
import { caPracticeSelect, caPracticeView, practiceWhere, pyqPracticeView } from '../../lib/practiceQuestionView';

/**
 * A student's open mistakes: questions whose latest saved attempt (any mode) was wrong or skipped. Pure ordering and paging rules live here
 * (and are unit-tested); `loadMistakes` adds the database reads. Nothing in this module reads or returns an answer key.
 */
export const HISTORY_CAP = 20000;
const LOOKUP_CHUNK = 2000;

export type Kind = 'PYQ' | 'CA';
export type MistakeOutcome = 'wrong' | 'skipped';
export type AttemptInput = { id: string; createdAt: Date; questionId: string; selected: string | null; isCorrect: boolean | null };
export type Candidate = { kind: Kind; questionId: string; outcome: MistakeOutcome; lastAttemptAt: Date; wrongCount: number; attemptCount: number };
export type Cursor = { t: number; k: Kind; i: string };

const compareText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const outcomeOf = (row: AttemptInput) => (row.selected === null ? 'skipped' : row.isCorrect === false ? 'wrong' : row.isCorrect === true ? 'correct' : 'unscored');

/** Which attempt is the latest for a question: newest `createdAt`, then the larger attempt id (plain string comparison). */
export const newerFirst = (a: AttemptInput, b: AttemptInput) => b.createdAt.getTime() - a.createdAt.getTime() || compareText(b.id, a.id);

/** The list order: latest attempt first, then past questions before current affairs, then question id ascending. */
export const listOrder = (a: Pick<Candidate, 'kind' | 'questionId'> & { t: number }, b: Pick<Candidate, 'kind' | 'questionId'> & { t: number }) =>
  b.t - a.t || (a.kind === b.kind ? 0 : a.kind === 'PYQ' ? -1 : 1) || compareText(a.questionId, b.questionId);

/** One table's attempts in, that table's open mistakes out. A question whose latest attempt is right or has no answer key is not a mistake. */
export function openMistakes(kind: Kind, rows: AttemptInput[]): Candidate[] {
  const byQuestion = new Map<string, { latest: AttemptInput; wrong: number; total: number }>();
  for (const row of [...rows].sort(newerFirst)) {
    const entry = byQuestion.get(row.questionId) ?? { latest: row, wrong: 0, total: 0 };
    entry.total++; if (outcomeOf(row) === 'wrong') entry.wrong++;
    byQuestion.set(row.questionId, entry);
  }
  const found: Candidate[] = [];
  for (const [questionId, entry] of byQuestion) {
    const outcome = outcomeOf(entry.latest);
    if (outcome === 'wrong' || outcome === 'skipped') found.push({ kind, questionId, outcome, lastAttemptAt: entry.latest.createdAt, wrongCount: entry.wrong, attemptCount: entry.total });
  }
  return found;
}

export const sortCandidates = (list: Candidate[]) => [...list].sort((a, b) => listOrder({ ...a, t: a.lastAttemptAt.getTime() }, { ...b, t: b.lastAttemptAt.getTime() }));

export const encodeCursor = (item: Pick<Candidate, 'kind' | 'questionId' | 'lastAttemptAt'>) => Buffer.from(JSON.stringify({ t: item.lastAttemptAt.getTime(), k: item.kind, i: item.questionId } satisfies Cursor)).toString('base64url');
export function decodeCursor(value: string): Cursor | null {
  try {
    const parsed = JSON.parse(Buffer.from(value, 'base64url').toString('utf8')) as Partial<Cursor>;
    return Number.isFinite(parsed.t) && (parsed.k === 'PYQ' || parsed.k === 'CA') && typeof parsed.i === 'string' ? { t: parsed.t as number, k: parsed.k, i: parsed.i } : null;
  } catch { return null; }
}

/** The page after `cursor` (strictly after that position in list order) from an already sorted list; `nextCursor` is set only if more remain. */
export function pageOf(sorted: Candidate[], cursor: Cursor | null, limit: number) {
  const rest = cursor ? sorted.filter((item) => listOrder({ ...item, t: item.lastAttemptAt.getTime() }, { kind: cursor.k, questionId: cursor.i, t: cursor.t }) > 0) : sorted;
  const items = rest.slice(0, limit);
  return { items, nextCursor: rest.length > limit ? encodeCursor(items[items.length - 1]!) : null };
}

export type MistakeFilters = { kind?: Kind; outcome?: MistakeOutcome; subjectId?: string; limit: number; cursor?: Cursor | null };

const chunks = <T>(list: T[]) => Array.from({ length: Math.ceil(list.length / LOOKUP_CHUNK) }, (_, i) => list.slice(i * LOOKUP_CHUNK, (i + 1) * LOOKUP_CHUNK));

export async function loadMistakes(userId: string, filters: MistakeFilters, options: { cap?: number } = {}) {
  const cap = options.cap ?? HISTORY_CAP;
  // Newest cap + 1 rows per table: getting the extra row back is the proof that older attempts exist, so `truncated` is never a guess.
  const [pyqRows, caRows] = await Promise.all([
    prisma.questionAttempt.findMany({ where: { userId }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: cap + 1, select: { id: true, createdAt: true, pyqQuestionId: true, selectedOptionId: true, isCorrect: true } }),
    prisma.newsQuestionAttempt.findMany({ where: { userId }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: cap + 1, select: { id: true, createdAt: true, newsQuestionId: true, selectedLabel: true, isCorrect: true } }),
  ]);
  const truncated = pyqRows.length > cap || caRows.length > cap;
  const pyq = pyqRows.slice(0, cap).map((row) => ({ id: row.id, createdAt: row.createdAt, questionId: row.pyqQuestionId, selected: row.selectedOptionId, isCorrect: row.isCorrect }));
  const ca = caRows.slice(0, cap).map((row) => ({ id: row.id, createdAt: row.createdAt, questionId: row.newsQuestionId, selected: row.selectedLabel, isCorrect: row.isCorrect }));

  let candidates = [...(filters.kind === 'CA' ? [] : openMistakes('PYQ', pyq)), ...(filters.kind === 'PYQ' ? [] : openMistakes('CA', ca))];
  if (filters.outcome) candidates = candidates.filter((item) => item.outcome === filters.outcome);

  // Keep only what a student may see now (published, practisable, in the chosen subject). Ids only, so this stays cheap.
  const visible = new Set<string>();
  for (const ids of chunks(candidates.filter((item) => item.kind === 'PYQ').map((item) => item.questionId))) {
    for (const row of await prisma.pYQQuestion.findMany({ where: { id: { in: ids }, ...practiceWhere, ...(filters.subjectId ? { subjectId: filters.subjectId } : {}) }, select: { id: true } })) visible.add(`PYQ:${row.id}`);
  }
  for (const ids of chunks(candidates.filter((item) => item.kind === 'CA').map((item) => item.questionId))) {
    for (const row of await prisma.newsPracticeQuestion.findMany({ where: { id: { in: ids }, published: true, currentAffair: { ...publishedNewsWhere, ...(filters.subjectId ? { subjects: { some: { subjectId: filters.subjectId } } } : {}) } }, select: { id: true } })) visible.add(`CA:${row.id}`);
  }
  const sorted = sortCandidates(candidates.filter((item) => visible.has(`${item.kind}:${item.questionId}`)));
  const page = pageOf(sorted, filters.cursor ?? null, filters.limit);

  const [pyqQuestions, caQuestions] = await Promise.all([
    prisma.pYQQuestion.findMany({ where: { id: { in: page.items.filter((item) => item.kind === 'PYQ').map((item) => item.questionId) } }, select: practicePyqSelect }),
    prisma.newsPracticeQuestion.findMany({ where: { id: { in: page.items.filter((item) => item.kind === 'CA').map((item) => item.questionId) } }, select: caPracticeSelect }),
  ]);
  const pyqById = new Map(pyqQuestions.map((q) => [q.id, q])); const caById = new Map(caQuestions.map((q) => [q.id, q]));
  const items = page.items.flatMap((item) => {
    const question = item.kind === 'PYQ' ? (pyqById.has(item.questionId) ? pyqPracticeView(pyqById.get(item.questionId)!) : null) : (caById.has(item.questionId) ? caPracticeView(caById.get(item.questionId)!) : null);
    return question ? [{ kind: item.kind, outcome: item.outcome, lastAttemptAt: item.lastAttemptAt.toISOString(), wrongCount: item.wrongCount, attemptCount: item.attemptCount, question }] : [];
  });
  return { total: sorted.length, items, nextCursor: page.nextCursor, truncated };
}
