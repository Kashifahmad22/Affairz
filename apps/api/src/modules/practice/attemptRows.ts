import { prisma } from '../../lib/prisma';
import type { AuditRow } from './audit';
import { primarySubject } from '../../lib/subjectAttribution';
import { afterKey, lookUpOnce, newestFirst, readAllRows } from './attemptBatches';

/** The most answers read per table. Far beyond any real student; reaching it is reported (`truncated`), never hidden. Injectable for tests. */
export const ATTEMPT_ROW_CEILING = 500000;
const BATCH = 5000; const LOOKUP_CHUNK = 2000;

const pyqDetail = { id: true, questionEn: true, questionNumber: true, subject: { select: { nameEn: true } }, paper: { select: { id: true, paperName: true, year: true, marksPerQuestion: true, negativeMarks: true } } } as const;
const newsDetail = { id: true, questionEn: true, currentAffair: { select: { id: true, publishedAt: true, subjects: { select: { subject: { select: { id: true, nameEn: true } } } } } } } as const;

/**
 * All of a student's answers as one list: past questions (PYQ or practice mode) and current-affairs practice questions, newest first.
 * A current-affairs answer is always practice mode (1 point for right) and is keyed `ca:<id>` so it never collides with a past question.
 * The whole history is read in batches and each question's details are looked up once, so the figures built from it are exact.
 */
export async function loadAttemptRows(userId: string, options: { maxRows?: number; batchSize?: number } = {}): Promise<{ rows: AuditRow[]; truncated: boolean }> {
  const maxRows = options.maxRows ?? ATTEMPT_ROW_CEILING; const batch = options.batchSize ?? BATCH;
  const [pyq, news] = await Promise.all([
    readAllRows((cursor, take) => prisma.questionAttempt.findMany({ where: { userId, ...afterKey(cursor) }, orderBy: [...newestFirst], take, select: { id: true, createdAt: true, mode: true, isCorrect: true, selectedOptionId: true, points: true, pyqQuestionId: true } }), maxRows, batch),
    readAllRows((cursor, take) => prisma.newsQuestionAttempt.findMany({ where: { userId, ...afterKey(cursor) }, orderBy: [...newestFirst], take, select: { id: true, createdAt: true, selectedLabel: true, isCorrect: true, points: true, newsQuestionId: true } }), maxRows, batch),
  ]);
  const [pyqQuestions, newsQuestions] = await Promise.all([
    lookUpOnce(pyq.rows.map((row) => row.pyqQuestionId), LOOKUP_CHUNK, async (ids) => new Map((await prisma.pYQQuestion.findMany({ where: { id: { in: ids } }, select: pyqDetail })).map((q) => [q.id, q]))),
    lookUpOnce(news.rows.map((row) => row.newsQuestionId), LOOKUP_CHUNK, async (ids) => new Map((await prisma.newsPracticeQuestion.findMany({ where: { id: { in: ids } }, select: newsDetail })).map((q) => [q.id, q]))),
  ]);
  const fromPyq = pyq.rows.flatMap((row): AuditRow[] => {
    const question = pyqQuestions.get(row.pyqQuestionId);
    return question ? [{ id: row.id, createdAt: row.createdAt, mode: row.mode, isCorrect: row.isCorrect, selectedOptionId: row.selectedOptionId, points: row.points, pyqQuestion: question }] : [];
  });
  const fromNews = news.rows.flatMap((row): AuditRow[] => {
    const question = newsQuestions.get(row.newsQuestionId);
    if (!question) return [];
    return [{
      id: row.id, createdAt: row.createdAt, mode: 'PRACTICE', isCorrect: row.isCorrect, selectedOptionId: row.selectedLabel, points: row.points,
      pyqQuestion: {
        id: `ca:${question.id}`, kind: 'CA', articleId: question.currentAffair.id, questionEn: question.questionEn, questionNumber: null,
        subject: primarySubject(question.currentAffair.subjects),
        paper: { id: 'current-affairs', paperName: 'Current affairs practice', year: question.currentAffair.publishedAt.getUTCFullYear() },
      },
    }];
  });
  return { rows: [...fromPyq, ...fromNews], truncated: pyq.truncated || news.truncated };
}
