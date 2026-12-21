import { prisma } from '../../lib/prisma';
import type { AuditRow } from './audit';

/**
 * The one subject a current-affairs answer counts toward when its article has several tags: the alphabetically first
 * subject name (case-insensitive), ties broken by the smaller subject id. A fixed rule, so the same answer always lands
 * under the same subject whatever order the tags were stored or returned in. An article with no tags has none.
 */
export function primarySubject(tags: { subject: { id: string; nameEn: string } }[]): { nameEn: string } | null {
  const first = [...tags].sort((a, b) => a.subject.nameEn.toLowerCase().localeCompare(b.subject.nameEn.toLowerCase(), 'en') || (a.subject.id < b.subject.id ? -1 : a.subject.id > b.subject.id ? 1 : 0))[0];
  return first ? { nameEn: first.subject.nameEn } : null;
}

/**
 * All of a student's answers as one list: past questions (PYQ or practice mode) and current-affairs practice questions.
 * A current-affairs answer is always practice mode (1 point for right) and is keyed `ca:<id>` so it never collides with a past question.
 */
export async function loadAttemptRows(userId: string): Promise<AuditRow[]> {
  const [pyq, news] = await Promise.all([
    prisma.questionAttempt.findMany({
      where: { userId }, orderBy: { createdAt: 'desc' }, take: 20000,
      select: { id: true, createdAt: true, mode: true, isCorrect: true, selectedOptionId: true, points: true, pyqQuestion: { select: { id: true, questionEn: true, questionNumber: true, subject: { select: { nameEn: true } }, paper: { select: { id: true, paperName: true, year: true, marksPerQuestion: true, negativeMarks: true } } } } },
    }),
    prisma.newsQuestionAttempt.findMany({
      where: { userId }, orderBy: { createdAt: 'desc' }, take: 20000,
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
