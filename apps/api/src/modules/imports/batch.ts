import { z } from 'zod';
import { prisma } from '../../lib/prisma';
import { applyTags, tagDocumentSchema, type ApplyTagsResult, type TagDocument } from '../pyq/tags';
import { suggestSubject, type Suggestion } from '../catalog/subjectSuggest';
import { recordAudit } from '../audit/record';
import { approveItem } from './approve';
import { CONTEXT_KEY, ImportError, type ItemContext } from './stage';

const uuid = z.string().uuid();

export const approveBatchInputSchema = z.object({ subjectId: uuid.optional(), topicId: uuid.optional(), useSuggestions: z.boolean().optional(), tags: tagDocumentSchema.optional() })
  .refine((input) => [Boolean(input.subjectId), Boolean(input.useSuggestions), Boolean(input.tags)].filter(Boolean).length === 1, { message: 'Give exactly one of subjectId, useSuggestions or tags' });

export interface ItemSuggestion extends Suggestion { subjectId: string }

/** Text a reviewer would read: the question and its English options. */
function itemTexts(payload: Record<string, unknown>): string[] {
  const options = (payload.options as { textEn?: string }[] | undefined) ?? [];
  return [String(payload.questionEn ?? ''), ...options.map((option) => option.textEn ?? '')];
}

/** Keyword suggestions for the pending items of a batch, keyed by item id. Items with no clear suggestion, or whose suggested subject is not in the catalog, are left out. */
export async function suggestionsForBatch(batchId: string): Promise<Record<string, ItemSuggestion>> {
  if (!(await prisma.importBatch.findUnique({ where: { id: batchId }, select: { id: true } }))) throw new ImportError('Import batch not found', 404);
  const subjects = await prisma.subject.findMany({ select: { id: true, nameEn: true }, orderBy: { createdAt: 'asc' } });
  const idByName = new Map<string, string>();
  for (const subject of subjects) if (!idByName.has(subject.nameEn)) idByName.set(subject.nameEn, subject.id);
  const pending = await prisma.importItem.findMany({ where: { batchId, status: 'PENDING' }, orderBy: { position: 'asc' } });
  const result: Record<string, ItemSuggestion> = {};
  for (const item of pending) {
    const suggestion = suggestSubject(itemTexts(item.payload as Record<string, unknown>));
    const subjectId = suggestion && idByName.get(suggestion.subjectName);
    if (suggestion && subjectId) result[item.id] = { ...suggestion, subjectId };
  }
  return result;
}
export interface BatchSkip { itemId: string; questionNumber: number | null; reason: string }

/** Why an item should not be approved in bulk (it needs a person's eye), or null when it is clean. */
function bulkSkipReason(item: { payload: unknown; duplicateOfQuestionId: string | null }): string | null {
  const stored = item.payload as Record<string, unknown>;
  const context = stored[CONTEXT_KEY] as ItemContext | undefined;
  if (!context || context.kind !== 'PYQ') return 'Bulk approval covers PYQ batches only';
  if (item.duplicateOfQuestionId) return 'Possible duplicate of an existing question';
  const confidence = stored.extractionConfidence as number | undefined;
  if (confidence !== undefined && confidence < 1) return `Flagged during extraction (confidence ${Math.round(confidence * 100)}%)`;
  if (stored.format !== 'DESCRIPTIVE' && context.paper.answerKeyKind !== 'NONE' && !stored.answerLabel) return 'No answer in the key for this question';
  return null;
}

/**
 * Approves every clean pending item of a batch as a draft (never published), one transaction per item, so a bad item cannot block the rest.
 * Items that are flagged, possible duplicates, lack an answer on a keyed paper, or fail the normal approval checks stay pending with a reason.
 */
export async function approveBatch(batchId: string, reviewerId: string, input: { subjectId?: string; topicId?: string; useSuggestions?: boolean; tags?: TagDocument }): Promise<{ approved: number; skipped: BatchSkip[]; pendingLeft: number; tagged?: ApplyTagsResult }> {
  const batch = await prisma.importBatch.findUnique({ where: { id: batchId } });
  if (!batch) throw new ImportError('Import batch not found', 404);
  const suggestions = input.useSuggestions ? await suggestionsForBatch(batchId) : {};
  const pending = await prisma.importItem.findMany({ where: { batchId, status: 'PENDING' }, orderBy: { position: 'asc' } });
  let approved = 0;
  const skipped: BatchSkip[] = [];
  const tagBySubject = new Map<number, string>();
  let subjectIds = new Map<string, string>();
  if (input.tags) {
    const { year, stage, paperCode } = input.tags.meta;
    for (const item of pending) {
      const paper = ((item.payload as Record<string, unknown>)[CONTEXT_KEY] as { paper?: { year?: number; stage?: string; paperCode?: string } } | undefined)?.paper;
      if (paper?.year !== year || paper?.stage !== stage || paper?.paperCode !== paperCode) throw new ImportError(`This tag file is for ${year} ${stage} ${paperCode}, which is not the paper of this batch`, 400);
    }
    subjectIds = new Map((await prisma.subject.findMany()).map((subject) => [subject.nameEn, subject.id]));
    for (const tag of input.tags.tags) if (tag.subject) tagBySubject.set(tag.questionNumber, tag.subject);
  }
  for (const item of pending) {
    const questionNumber = ((item.payload as Record<string, unknown>).questionNumber as number | undefined) ?? null;
    const reason = bulkSkipReason(item);
    if (reason) { skipped.push({ itemId: item.id, questionNumber, reason }); continue; }
    const suggestion = suggestions[item.id];
    const tagSubject = questionNumber === null ? undefined : tagBySubject.get(questionNumber);
    const subjectId = input.tags ? (tagSubject ? subjectIds.get(tagSubject) : undefined) : input.useSuggestions ? (suggestion?.confident ? suggestion.subjectId : undefined) : input.subjectId;
    if (!subjectId && input.tags) { skipped.push({ itemId: item.id, questionNumber, reason: tagSubject ? `Tagged subject "${tagSubject}" is not in the subject catalog; pick the subject yourself` : 'No subject in the tag file for this question; pick the subject yourself' }); continue; }
    if (!subjectId) { skipped.push({ itemId: item.id, questionNumber, reason: suggestion ? `Subject suggestion (${suggestion.subjectName}) is not confident enough; pick the subject yourself` : 'No clear subject suggestion; pick the subject yourself' }); continue; }
    try {
      await approveItem(item.id, reviewerId, { subjectId, topicId: input.topicId });
      approved += 1;
    } catch (error) {
      if (error instanceof ImportError) skipped.push({ itemId: item.id, questionNumber, reason: error.message });
      else if (error instanceof z.ZodError) skipped.push({ itemId: item.id, questionNumber, reason: error.issues.map((issue) => issue.message).join('; ') });
      else throw error;
    }
  }
  const tagged = input.tags && approved > 0 ? await applyTags(input.tags) : undefined;
  if (approved > 0) await prisma.$transaction((tx) => recordAudit(tx, { actorId: reviewerId, action: 'import.batch.approve', entityType: 'import-batch', entityId: batchId, metadata: { approved, skipped: skipped.length } }));
  return { approved, skipped, pendingLeft: skipped.length, ...(tagged ? { tagged } : {}) };
}

export const articleBatchInputSchema = z.object({ subjectId: uuid.optional(), useDraftSubjects: z.boolean().optional() })
  .refine((input) => Boolean(input.subjectId) !== Boolean(input.useDraftSubjects), { message: 'Give either subjectId or useDraftSubjects, not both and not neither' });

/**
 * Approves every clean pending article of a batch as a draft (never published). The subject comes from the one chosen, or from each article's own
 * AI-suggested subjects (only names found in the catalog). Articles with no resolvable subject, a headline that already exists (in the library or
 * earlier in this batch), or that fail the normal approval checks stay pending with a reason.
 */
export async function approveArticleBatch(batchId: string, reviewerId: string, input: { subjectId?: string; useDraftSubjects?: boolean }): Promise<{ approved: number; withPracticeQuestions: number; skipped: BatchSkip[]; pendingLeft: number }> {
  const batch = await prisma.importBatch.findUnique({ where: { id: batchId } });
  if (!batch) throw new ImportError('Import batch not found', 404);
  if (batch.kind !== 'ARTICLE') throw new ImportError('This is not an article batch', 400);
  const subjectIds = new Map((await prisma.subject.findMany()).map((subject) => [subject.nameEn, subject.id]));
  const pending = await prisma.importItem.findMany({ where: { batchId, status: 'PENDING' }, orderBy: { position: 'asc' } });
  const headlines = pending.map((item) => String((item.payload as Record<string, unknown>).headlineEn ?? '').trim()).filter(Boolean);
  const existing = new Set((await prisma.currentAffair.findMany({ where: { headlineEn: { in: headlines, mode: 'insensitive' } }, select: { headlineEn: true } })).map((row) => row.headlineEn.toLowerCase()));
  let approved = 0, withPracticeQuestions = 0;
  const skipped: BatchSkip[] = [];
  for (const item of pending) {
    const payload = item.payload as Record<string, unknown>;
    const headline = String(payload.headlineEn ?? '').trim();
    const skip = (reason: string) => skipped.push({ itemId: item.id, questionNumber: null, reason: `${headline.slice(0, 60) || 'Untitled'}: ${reason}` });
    if (!headline) { skip('No headline'); continue; }
    if (existing.has(headline.toLowerCase())) { skip('An article with this headline already exists'); continue; }
    const ids = input.subjectId ? [input.subjectId] : [...new Set(((payload.suggestedSubjects as string[] | undefined) ?? []).map((name) => subjectIds.get(name)).filter((id): id is string => Boolean(id)))];
    if (!ids.length) { skip('No subject in the catalog matches the AI suggestion; pick the subject yourself'); continue; }
    try {
      await approveItem(item.id, reviewerId, { subjectIds: ids });
      existing.add(headline.toLowerCase());
      approved += 1;
      if (Array.isArray(payload.practiceQuestions) && payload.practiceQuestions.length) withPracticeQuestions += 1;
    } catch (error) {
      if (error instanceof ImportError) skip(error.message);
      else if (error instanceof z.ZodError) skip(error.issues.map((issue) => issue.message).join('; '));
      else throw error;
    }
  }
  if (approved > 0) await prisma.$transaction((tx) => recordAudit(tx, { actorId: reviewerId, action: 'import.batch.approve', entityType: 'import-batch', entityId: batchId, metadata: { approved, withPracticeQuestions, skipped: skipped.length } }));
  return { approved, withPracticeQuestions, skipped, pendingLeft: skipped.length };
}

/** Publishes the draft questions that a person approved from this batch. Questions without an answer (objective ones) stay draft: students must never see an unanswered question. */
export async function publishApproved(batchId: string, actorId: string): Promise<{ published: number; skippedNoAnswer: number }> {
  const batch = await prisma.importBatch.findUnique({ where: { id: batchId }, select: { id: true, kind: true } });
  if (!batch) throw new ImportError('Import batch not found', 404);
  const items = await prisma.importItem.findMany({ where: { batchId, status: 'APPROVED', createdRecordId: { not: null } }, select: { createdRecordId: true } });
  const recordIds = items.map((item) => item.createdRecordId as string);
  if (batch.kind === 'ARTICLE') {
    const { count } = await prisma.currentAffair.updateMany({ where: { id: { in: recordIds }, status: 'VERIFIED', publicationStatus: 'DRAFT' }, data: { publicationStatus: 'PUBLISHED' } });
    // The edition brief of this batch (snapshot, Mains practice, recall) goes live with its first published article, never before.
    if (count > 0) await prisma.dailyEdition.updateMany({ where: { importBatchId: batchId, publicationStatus: 'DRAFT' }, data: { publicationStatus: 'PUBLISHED' } });
    if (count > 0) await prisma.$transaction((tx) => recordAudit(tx, { actorId, action: 'import.batch.publish', entityType: 'import-batch', entityId: batchId, metadata: { published: count, skippedNoAnswer: 0 } }));
    return { published: count, skippedNoAnswer: 0 };
  }
  const questions = await prisma.pYQQuestion.findMany({ where: { id: { in: recordIds }, publicationStatus: 'DRAFT' }, select: { id: true, format: true, correctOptionId: true } });
  const ready = questions.filter((question) => question.format === 'DESCRIPTIVE' || question.correctOptionId);
  const { count } = await prisma.pYQQuestion.updateMany({ where: { id: { in: ready.map((question) => question.id) } }, data: { verificationStatus: 'VERIFIED', publicationStatus: 'PUBLISHED' } });
  if (count > 0) await prisma.$transaction((tx) => recordAudit(tx, { actorId, action: 'import.batch.publish', entityType: 'import-batch', entityId: batchId, metadata: { published: count, skippedNoAnswer: questions.length - ready.length } }));
  return { published: count, skippedNoAnswer: questions.length - ready.length };
}

