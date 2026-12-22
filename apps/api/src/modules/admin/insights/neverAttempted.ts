import { prisma } from '../../../lib/prisma';
import { snippet } from './contentRules';
import { decodeCursor, encodeCursor } from './questionRules';
import type { Kind } from './questions';

const students = { none: { user: { role: 'STUDENT' } } } as const;

/** Live questions that no student has answered yet. A gap in use, not a sign of a poor question. */
export async function buildNeverAttempted(kind: Kind, limit: number, cursor: string | undefined) {
  const offset = decodeCursor(cursor);
  if (offset === null) return { error: 'The page token is not valid.' } as const;
  const page = { skip: offset, take: limit + 1 };
  if (kind === 'pyq') {
    const where = { publicationStatus: 'PUBLISHED', verificationStatus: 'VERIFIED', attempts: students } as const;
    const [total, rows] = await Promise.all([prisma.pYQQuestion.count({ where }), prisma.pYQQuestion.findMany({ where, ...page, orderBy: [{ paper: { year: 'desc' } }, { questionNumber: 'asc' }, { id: 'asc' }], select: { id: true, questionNumber: true, questionEn: true, subject: { select: { nameEn: true } }, paper: { select: { year: true, paperName: true } } } })]);
    return { error: undefined, data: { kind, total, rows: rows.slice(0, limit).map((r) => ({ id: r.id, year: r.paper.year, paperName: r.paper.paperName, questionNumber: r.questionNumber, subject: r.subject?.nameEn ?? null, snippet: snippet(r.questionEn) })) }, nextCursor: rows.length > limit ? encodeCursor(offset + limit) : null } as const;
  }
  const where = { published: true, currentAffair: { publicationStatus: 'PUBLISHED', status: 'VERIFIED' }, attempts: students } as const;
  const [total, rows] = await Promise.all([prisma.newsPracticeQuestion.count({ where }), prisma.newsPracticeQuestion.findMany({ where, ...page, orderBy: [{ createdAt: 'desc' }, { id: 'asc' }], select: { id: true, position: true, questionEn: true, currentAffair: { select: { headlineEn: true } } } })]);
  return { error: undefined, data: { kind, total, rows: rows.slice(0, limit).map((r) => ({ id: r.id, article: r.currentAffair.headlineEn, position: r.position + 1, snippet: snippet(r.questionEn) })) }, nextCursor: rows.length > limit ? encodeCursor(offset + limit) : null } as const;
}
