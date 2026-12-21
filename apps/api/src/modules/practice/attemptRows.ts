import { prisma } from '../../lib/prisma';
import type { AuditRow } from './audit';
import { primarySubject } from '../../lib/subjectAttribution';

/**
 * All of a student's answers as one list: past questions (PYQ or practice mode) and current-affairs practice questions.
 * A current-affairs answer is always practice mode (1 point for right) and is keyed `ca:<id>` so it never collides with a past question.
 */
/** The newest rows read per table. Injectable so tests can show what a cap does without writing tens of thousands of rows. */
export const ATTEMPT_ROW_CAP = 20000;
export async function loadAttemptRows(userId: string, options: { cap?: number } = {}): Promise<AuditRow[]> {
  const cap = options.cap ?? ATTEMPT_ROW_CAP;
  const [pyq, news] = await Promise.all([
    prisma.questionAttempt.findMany({
      where: { userId }, orderBy: { createdAt: 'desc' }, take: cap,
      select: { id: true, createdAt: true, mode: true, isCorrect: true, selectedOptionId: true, points: true, pyqQuestion: { select: { id: true, questionEn: true, questionNumber: true, subject: { select: { nameEn: true } }, paper: { select: { id: true, paperName: true, year: true, marksPerQuestion: true, negativeMarks: true } } } } },
    }),
    prisma.newsQuestionAttempt.findMany({
      where: { userId }, orderBy: { createdAt: 'desc' }, take: cap,
      select: { id: true, createdAt: true, selectedLabel: true, isCorrect: true, points: true, newsQuestion: { select: { id: true, questionEn: true, currentAffair: { select: { id: true, publishedAt: true, subjects: { select: { subject: { select: { id: true, nameEn: true } } } } } } } } },
    }),
  ]);
  const fromNews: AuditRow[] = news.map((row) => ({
    id: row.id, createdAt: row.createdAt, mode: 'PRACTICE', isCorrect: row.isCorrect, selectedOptionId: row.selectedLabel, points: row.points,
    pyqQuestion: {
      id: `ca:${row.newsQuestion.id}`, kind: 'CA', articleId: row.newsQuestion.currentAffair.id, questionEn: row.newsQuestion.questionEn, questionNumber: null,
      subject: primarySubject(row.newsQuestion.currentAffair.subjects),
      paper: { id: 'current-affairs', paperName: 'Current affairs practice', year: row.newsQuestion.currentAffair.publishedAt.getUTCFullYear() },
    },
  }));
  return [...pyq, ...fromNews];
}
