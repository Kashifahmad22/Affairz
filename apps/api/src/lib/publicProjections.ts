import type { Prisma } from '@prisma/client';

/** Visibility filter for content that students may see. */
export const publishedPyqWhere = { verificationStatus: 'VERIFIED', publicationStatus: 'PUBLISHED' } as const satisfies Prisma.PYQQuestionWhereInput;
export const publishedNewsWhere = { status: 'VERIFIED', publicationStatus: 'PUBLISHED' } as const satisfies Prisma.CurrentAffairWhereInput;

/**
 * Student-facing PYQ fields. Never includes the answer key (correctOptionId),
 * structured answer data, explanations, or editorial workflow state. Every public
 * response that embeds a PYQ must use this select instead of `include`.
 *
 * Explanations are excluded here, at the single source: for an objective (option
 * based) question the explanation usually names the answer, so it is returned only
 * in the reply to an attempt (POST /practice/check, /practice/attempts). The one
 * deliberate exception is a DESCRIPTIVE (Mains) question, which has no options and
 * no attempt workflow: its explanation is the model answer shown on the detail page,
 * served by `descriptiveModelAnswer` below and only from GET /pyqs/:id.
 */
export const publicPyqSelect = {
  id: true, paperId: true, subjectId: true, topicId: true, questionNumber: true, originalLanguage: true, format: true, currentAffairsLevel: true, currentAffairsType: true,
  marks: true, wordLimit: true, questionEn: true, questionHi: true, sourceDocument: true,
  options: { select: { id: true, label: true, textEn: true, textHi: true }, orderBy: { label: 'asc' } },
  paper: { select: { id: true, year: true, paperName: true, answerKeyKind: true, examination: { select: { id: true, code: true, name: true } } } },
  subject: true, topic: true,
} as const satisfies Prisma.PYQQuestionSelect;

/** Practice view. Identical to the public select: explanations are returned only after an attempt. Kept as a named alias for call sites. */
export const practicePyqSelect = publicPyqSelect;

/** Model answer for a published DESCRIPTIVE question only. Returns an empty object for objective questions so the key never leaks. */
export async function descriptiveModelAnswer(db: { pYQQuestion: { findFirst: (args: Prisma.PYQQuestionFindFirstArgs) => Promise<unknown> } }, id: string): Promise<{ explanationEn?: string | null; explanationHi?: string | null }> {
  const row = await db.pYQQuestion.findFirst({ where: { id, ...publishedPyqWhere, format: 'DESCRIPTIVE', options: { none: {} } }, select: { explanationEn: true, explanationHi: true } }) as { explanationEn: string | null; explanationHi: string | null } | null;
  return row ? { explanationEn: row.explanationEn, explanationHi: row.explanationHi } : {};
}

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
