import { z } from 'zod';
import { prisma } from '../../lib/prisma';

const formats = ['SINGLE_CORRECT', 'MULTIPLE_STATEMENTS', 'ASSERTION_REASON', 'MATCH_FOLLOWING', 'CHRONOLOGY', 'DESCRIPTIVE'] as const;

/** One tag per question, as written by `affairz pyq tag`. AI drafts: never shown as reviewed. */
export const tagDocumentSchema = z.object({
  meta: z.object({ year: z.number().int(), stage: z.enum(['PRELIMS', 'MAINS']), paperCode: z.string().min(1), tagMethod: z.string().default('AI-draft') }),
  tags: z.array(z.object({
    questionNumber: z.number().int().positive(),
    format: z.enum(formats).optional(),
    subject: z.string().min(1).optional(),
    currentAffairsLevel: z.number().int().min(0).max(2),
    caType: z.string().min(1).max(40),
    reason: z.string().max(1000).optional(),
    confidence: z.number().min(0).max(1).optional(),
  })).min(1).max(500),
});
export type TagDocument = z.infer<typeof tagDocumentSchema>;

export interface ApplyTagsResult { paper: string; applied: number; skippedReviewed: number; notFound: number[]; subjectSet: number; subjectKept: number; subjectUnknown: string[] }

/**
 * Writes AI-draft tags onto already-imported questions, matched by paper
 * (year, stage, paper code) and question number. A question a person has marked
 * as tag-reviewed is never overwritten. An existing subject is kept: the AI subject
 * only fills an empty one. Never publishes or changes the answer key.
 */
export async function applyTags(doc: TagDocument): Promise<ApplyTagsResult> {
  const { year, stage, paperCode, tagMethod } = doc.meta;
  const papers = await prisma.pYQPaper.findMany({ where: { year, stage, paperCode } });
  if (papers.length !== 1) throw Object.assign(new Error(papers.length ? 'More than one paper matches this tag file' : `No imported paper for ${year} ${stage} ${paperCode}`), { statusCode: papers.length ? 409 : 404 });
  const paper = papers[0];
  const subjects = new Map((await prisma.subject.findMany()).map((subject) => [subject.nameEn, subject.id]));
  const questions = await prisma.pYQQuestion.findMany({ where: { paperId: paper.id }, select: { id: true, questionNumber: true, subjectId: true, tagReviewed: true } });
  const byNumber = new Map(questions.map((question) => [question.questionNumber, question]));
  const result: ApplyTagsResult = { paper: paper.paperName, applied: 0, skippedReviewed: 0, notFound: [], subjectSet: 0, subjectKept: 0, subjectUnknown: [] };
  for (const tag of doc.tags) {
    const question = byNumber.get(tag.questionNumber);
    if (!question) { result.notFound.push(tag.questionNumber); continue; }
    if (question.tagReviewed) { result.skippedReviewed += 1; continue; }
    const subjectId = tag.subject ? subjects.get(tag.subject) : undefined;
    if (tag.subject && !subjectId && !result.subjectUnknown.includes(tag.subject)) result.subjectUnknown.push(tag.subject);
    const setSubject = Boolean(subjectId) && !question.subjectId;
    if (subjectId) { if (setSubject) result.subjectSet += 1; else result.subjectKept += 1; }
    await prisma.pYQQuestion.update({
      where: { id: question.id },
      data: {
        ...(tag.format ? { format: tag.format } : {}),
        currentAffairsLevel: tag.currentAffairsLevel,
        currentAffairsType: tag.currentAffairsLevel === 0 ? null : tag.caType,
        tagReason: tag.reason ?? null, tagConfidence: tag.confidence ?? null, tagMethod, tagReviewed: false,
        ...(setSubject && subjectId ? { subjectId } : {}),
      },
    });
    result.applied += 1;
  }
  return result;
}

export interface PatternProfile { questions: number; currentAffairs: number; byLevel: Record<string, number>; byType: Record<string, number>; byFormat: Record<string, number>; bySubject: Record<string, number>; byYear: { year: number; questions: number; currentAffairs: number }[] }

const tally = (counts: Record<string, number>, key: string | null | undefined) => { const k = key || 'Unspecified'; counts[k] = (counts[k] ?? 0) + 1; };

/** Aggregate only (no question text): how current affairs is asked in published, tagged PYQs. */
export async function patternProfile(): Promise<PatternProfile> {
  const rows = await prisma.pYQQuestion.findMany({
    where: { verificationStatus: 'VERIFIED', publicationStatus: 'PUBLISHED', currentAffairsLevel: { not: null } },
    select: { format: true, currentAffairsLevel: true, currentAffairsType: true, subject: { select: { nameEn: true } }, paper: { select: { year: true } } },
  });
  const profile: PatternProfile = { questions: rows.length, currentAffairs: 0, byLevel: {}, byType: {}, byFormat: {}, bySubject: {}, byYear: [] };
  const years = new Map<number, { year: number; questions: number; currentAffairs: number }>();
  for (const row of rows) {
    const year = years.get(row.paper.year) ?? { year: row.paper.year, questions: 0, currentAffairs: 0 };
    year.questions += 1; years.set(row.paper.year, year);
    tally(profile.byLevel, String(row.currentAffairsLevel));
    if (!row.currentAffairsLevel) continue;
    profile.currentAffairs += 1; year.currentAffairs += 1;
    tally(profile.byType, row.currentAffairsType); tally(profile.byFormat, row.format); tally(profile.bySubject, row.subject?.nameEn);
  }
  profile.byYear = [...years.values()].sort((a, b) => a.year - b.year);
  return profile;
}
