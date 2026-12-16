import type { Prisma } from '@prisma/client';

/** Visibility filter for content that students may see. */
export const publishedPyqWhere = { verificationStatus: 'VERIFIED', publicationStatus: 'PUBLISHED' } as const satisfies Prisma.PYQQuestionWhereInput;
export const publishedNewsWhere = { status: 'VERIFIED', publicationStatus: 'PUBLISHED' } as const satisfies Prisma.CurrentAffairWhereInput;

/**
 * Student-facing PYQ fields. Never includes the answer key (correctOptionId),
 * structured answer data, or editorial workflow state. Every public response
 * that embeds a PYQ must use this select instead of `include`.
 */
export const publicPyqSelect = {
  id: true, paperId: true, subjectId: true, topicId: true, questionNumber: true, originalLanguage: true, format: true,
  questionEn: true, questionHi: true, explanationEn: true, explanationHi: true, sourceDocument: true,
  options: { select: { id: true, label: true, textEn: true, textHi: true }, orderBy: { label: 'asc' } },
  paper: { select: { id: true, year: true, paperName: true, examination: { select: { id: true, code: true, name: true } } } },
  subject: true, topic: true,
} as const satisfies Prisma.PYQQuestionSelect;

/** Practice view: same as public, minus explanations (returned only after an attempt). */
export const practicePyqSelect = { ...publicPyqSelect, explanationEn: false, explanationHi: false } as const satisfies Prisma.PYQQuestionSelect;
