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
  id: true, paperId: true, subjectId: true, topicId: true, questionNumber: true, originalLanguage: true, format: true, currentAffairsLevel: true, currentAffairsType: true,
  marks: true, wordLimit: true, questionEn: true, questionHi: true, explanationEn: true, explanationHi: true, sourceDocument: true,
  options: { select: { id: true, label: true, textEn: true, textHi: true }, orderBy: { label: 'asc' } },
  paper: { select: { id: true, year: true, paperName: true, answerKeyKind: true, examination: { select: { id: true, code: true, name: true } } } },
  subject: true, topic: true,
} as const satisfies Prisma.PYQQuestionSelect;

/** Practice view: same as public, minus explanations (returned only after an attempt). */
export const practicePyqSelect = { ...publicPyqSelect, explanationEn: false, explanationHi: false } as const satisfies Prisma.PYQQuestionSelect;

const taxonomySelect = { subjects: { include: { subject: true } }, topics: { include: { topic: true } } } as const;

/**
 * Student-facing current-affair fields. Never includes sourceText, reviewer IDs,
 * AI-draft or retrieval metadata, or workflow status. Every public response that
 * embeds a current affair must use this select instead of `include`.
 */
export const publicNewsSelect = {
  id: true, headlineEn: true, headlineHi: true, summaryEn: true, summaryHi: true, contentEn: true, contentHi: true,
  importantFacts: true, caType: true, likelyFormats: true, category: true, contentKind: true, sourceName: true, sourceUrl: true, originalUrl: true, publishedAt: true,
  source: { select: { id: true, name: true, kind: true, homepageUrl: true, displayPolicy: true } },
  ...taxonomySelect,
} as const satisfies Prisma.CurrentAffairSelect;

/** Adds `fullText` only when the article's source licenses full-text display. */
export function withLicensedText<T extends { source?: { displayPolicy: string } | null }>(article: T, sourceText: string | null | undefined): T & { fullText?: string } {
  if (article.source?.displayPolicy === 'FULL_TEXT_LICENSED' && sourceText) return { ...article, fullText: sourceText };
  return article;
}
