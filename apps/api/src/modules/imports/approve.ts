import { defaultScheme } from '../practice/scoring';
import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../lib/prisma';
import { contentHash } from './contentHash';
import { applyTags, tagDocumentSchema, type ApplyTagsResult, type TagDocument } from '../pyq/tags';
import { articleItemSchema, pyqItemSchema, stageFormatError, type ArticleItem, type PyqItem } from './format';
import { suggestSubject, type Suggestion } from '../catalog/subjectSuggest';
import { CONTEXT_KEY, ImportError, type ItemContext } from './stage';

export interface ApproveInput {
  payload?: unknown;
  subjectId?: string;
  topicId?: string;
  subjectIds?: string[];
  topicIds?: string[];
  examinationIds?: string[];
}

const uuid = z.string().uuid();
export const approveInputSchema = z.object({
  payload: z.unknown().optional(),
  subjectId: uuid.optional(),
  topicId: uuid.optional(),
  subjectIds: z.array(uuid).optional(),
  topicIds: z.array(uuid).optional(),
  examinationIds: z.array(uuid).optional(),
});
export const rejectInputSchema = z.object({ note: z.string().trim().min(1).max(500) });

/** Written by the Python toolkit's placeholder drafts (tools/affairz_tools/article/draft.py PLACEHOLDER); keep in sync. */
export const ARTICLE_PLACEHOLDER = 'TODO: write summary';

const NOT_PENDING = 'Item has already been reviewed';

async function lockPending(tx: Prisma.TransactionClient, itemId: string) {
  const locked = await tx.$queryRaw<{ id: string; status: string }[]>`SELECT "id", "status"::text AS "status" FROM "ImportItem" WHERE "id" = ${itemId}::uuid FOR UPDATE`;
  if (!locked.length) throw new ImportError('Import item not found', 404);
  if (locked[0].status !== 'PENDING') throw new ImportError(NOT_PENDING, 409);
  return tx.importItem.findUniqueOrThrow({ where: { id: itemId } });
}

/** `afterCreate` is a test seam: it runs inside the transaction after the record is written and may throw to prove rollback. */
export interface ApproveHooks { afterCreate?: () => void | Promise<void> }

export async function approveItem(itemId: string, reviewerId: string, input: ApproveInput = {}, hooks: ApproveHooks = {}): Promise<{ recordId: string }> {
  return prisma.$transaction(async (tx) => {
    const item = await lockPending(tx, itemId);
    const stored = item.payload as Record<string, unknown>;
    const context = stored[CONTEXT_KEY] as ItemContext | undefined;
    if (!context) throw new ImportError('Import item has no document context', 400);
    const isPyq = context.kind === 'PYQ';
    const itemSchema = isPyq ? pyqItemSchema : articleItemSchema;
    const { [CONTEXT_KEY]: _ignored, ...storedItem } = stored;
    const storedHasEnglish = isPyq && Boolean((storedItem as { questionEn?: string }).questionEn?.trim());
    // Provenance is server-authoritative: whatever the client sends, the stored values win (and are filled in when omitted).
    const provenance = isPyq ? ['pageNumber', 'extractionMethod', 'extractionConfidence'] : ['aiDrafted', 'retrievedAt', 'caType', 'likelyFormats', 'practiceQuestions'];
    const candidate = { ...((input.payload ?? storedItem) as Record<string, unknown>) };
    for (const key of provenance) { const value = (storedItem as Record<string, unknown>)[key]; if (value === undefined) delete candidate[key]; else candidate[key] = value; }
    const payload = itemSchema.parse(candidate);
    const now = new Date();
    const recordId = isPyq
      ? await createQuestion(tx, context, payload as unknown as PyqItem, input, reviewerId, now, storedHasEnglish ? 'EN' : 'HI')
      : await createArticle(tx, context, payload as unknown as ArticleItem, input, reviewerId, now);
    await hooks.afterCreate?.();
    await tx.importItem.update({
      where: { id: itemId },
      data: { payload: { ...payload, [CONTEXT_KEY]: context } as Prisma.InputJsonValue, status: 'APPROVED', createdRecordId: recordId, reviewedById: reviewerId, reviewedAt: now },
    });
    return { recordId };
  });
}

export async function rejectItem(itemId: string, reviewerId: string, note: string): Promise<void> {
  const parsed = rejectInputSchema.parse({ note });
  await prisma.$transaction(async (tx) => {
    await lockPending(tx, itemId);
    await tx.importItem.update({ where: { id: itemId }, data: { status: 'REJECTED', reviewNote: parsed.note, reviewedById: reviewerId, reviewedAt: new Date() } });
  });
}

async function createQuestion(tx: Prisma.TransactionClient, context: Extract<ItemContext, { kind: 'PYQ' }>, item: PyqItem, input: ApproveInput, reviewerId: string, now: Date, originalLanguage: 'EN' | 'HI'): Promise<string> {
  if (!input.subjectId) throw new ImportError('Subject is required');
  const questionEn = item.questionEn?.trim();
  if (!questionEn) throw new ImportError('English text is required');
  if (item.options.length > 0 && item.options.every((option) => !option.textEn?.trim() && !option.textHi?.trim())) {
    throw new ImportError(`Question Q${item.questionNumber} has options with no text; edit or reject it`);
  }
  const { paper } = context;
  const formatError = stageFormatError(paper.stage, item.format);
  if (formatError) throw new ImportError(`Question Q${item.questionNumber}: ${formatError}`);
  const examination = await tx.examination.findUnique({ where: { code: paper.examCode } });
  if (!examination) throw new ImportError(`Unknown examination "${paper.examCode}"`);
  const paperName = `${paper.stage === 'PRELIMS' ? 'Prelims' : 'Mains'} ${paper.paperCode}`;
  const paperFields = {
    stage: paper.stage,
    paperCode: paper.paperCode,
    heldOn: new Date(`${paper.heldOn}T00:00:00Z`),
    bookletSeries: paper.bookletSeries,
    officialUrl: paper.officialUrl,
    answerKeyKind: paper.answerKeyKind,
    answerKeyFileSha256: paper.answerKeySha256,
    fileName: context.file?.name,
    fileSha256: context.file?.sha256,
    sourceDocument: context.file?.name,
  };
  const paperRow = await tx.pYQPaper.upsert({
    where: { examinationId_year_paperName: { examinationId: examination.id, year: paper.year, paperName } },
    update: paperFields,
    create: { examinationId: examination.id, year: paper.year, paperName, ...paperFields, ...defaultScheme(examination.code, paper.stage ?? 'PRELIMS', paper.paperCode) },
  });
  const question = await tx.pYQQuestion.create({
    data: {
      paperId: paperRow.id,
      subjectId: input.subjectId,
      topicId: input.topicId,
      questionNumber: item.questionNumber,
      originalLanguage,
      format: item.format,
      structuredData: item.structuredData === undefined ? undefined : (item.structuredData as Prisma.InputJsonValue),
      questionEn,
      questionHi: item.questionHi,
      sourceDocument: context.file?.name,
      marks: item.marks,
      wordLimit: item.wordLimit,
      pageNumber: item.pageNumber,
      extractionMethod: item.extractionMethod,
      extractionConfidence: item.extractionConfidence,
      contentHash: contentHash(questionEn),
      verificationStatus: 'VERIFIED',
      publicationStatus: 'DRAFT',
      reviewedById: reviewerId,
      reviewedAt: now,
      options: { create: item.options.map((option) => ({ label: option.label, textEn: option.textEn ?? option.textHi ?? '', textHi: option.textHi })) },
    },
    include: { options: true },
  });
  if (item.answerLabel) {
    const correct = question.options.find((option) => option.label === item.answerLabel);
    if (!correct) throw new ImportError('answerLabel must match an option label');
    await tx.pYQQuestion.update({ where: { id: question.id }, data: { correctOptionId: correct.id } });
  }
  return question.id;
}

async function createArticle(tx: Prisma.TransactionClient, context: Extract<ItemContext, { kind: 'ARTICLE' }>, item: ArticleItem, input: ApproveInput, reviewerId: string, now: Date): Promise<string> {
  const source = await tx.source.findFirst({ where: { name: { equals: context.sourceName, mode: 'insensitive' } } });
  if (!source) throw new ImportError(`Unknown source "${context.sourceName}"`);
  if ([item.summaryEn, item.contentEn, item.headlineEn].some((text) => text.includes(ARTICLE_PLACEHOLDER))) throw new ImportError('Article still has placeholder text; write the summary and body or reject it');
  let examinationIds = input.examinationIds;
  if (!examinationIds?.length) examinationIds = [(await tx.examination.findUniqueOrThrow({ where: { code: 'UPPCS' } })).id];
  const article = await tx.currentAffair.create({
    data: {
      headlineEn: item.headlineEn,
      headlineHi: item.headlineHi,
      summaryEn: item.summaryEn,
      summaryHi: item.summaryHi,
      contentEn: item.contentEn,
      contentHi: item.contentHi,
      importantFacts: item.importantFacts === undefined ? undefined : (item.importantFacts as Prisma.InputJsonValue),
      sourceName: source.name,
      sourceUrl: item.originalUrl,
      publishedAt: new Date(item.publishedAt),
      sourceId: source.id,
      originalUrl: item.originalUrl,
      retrievedAt: new Date(item.retrievedAt),
      sourceText: item.sourceText,
      contentKind: item.contentKind,
      aiDrafted: item.aiDrafted,
      caType: item.caType,
      likelyFormats: item.likelyFormats ?? [],
      practiceQuestions: { create: (item.practiceQuestions ?? []).map((question, position) => ({ position, format: question.format, questionEn: question.questionEn, options: question.options, correctLabel: question.correctLabel, explanationEn: question.explanationEn })) },
      status: 'VERIFIED',
      publicationStatus: 'DRAFT',
      reviewedById: reviewerId,
      reviewedAt: now,
      subjects: { create: (input.subjectIds ?? []).map((subjectId) => ({ subjectId })) },
      topics: { create: (input.topicIds ?? []).map((topicId) => ({ topicId })) },
      examinations: { create: examinationIds.map((examinationId) => ({ examinationId })) },
    },
  });
  return article.id;
}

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
  return { approved, withPracticeQuestions, skipped, pendingLeft: skipped.length };
}

/** Publishes the draft questions that a person approved from this batch. Questions without an answer (objective ones) stay draft: students must never see an unanswered question. */
export async function publishApproved(batchId: string): Promise<{ published: number; skippedNoAnswer: number }> {
  const batch = await prisma.importBatch.findUnique({ where: { id: batchId }, select: { id: true, kind: true } });
  if (!batch) throw new ImportError('Import batch not found', 404);
  const items = await prisma.importItem.findMany({ where: { batchId, status: 'APPROVED', createdRecordId: { not: null } }, select: { createdRecordId: true } });
  const recordIds = items.map((item) => item.createdRecordId as string);
  if (batch.kind === 'ARTICLE') {
    const { count } = await prisma.currentAffair.updateMany({ where: { id: { in: recordIds }, status: 'VERIFIED', publicationStatus: 'DRAFT' }, data: { publicationStatus: 'PUBLISHED' } });
    // The edition brief of this batch (snapshot, Mains practice, recall) goes live with its first published article, never before.
    if (count > 0) await prisma.dailyEdition.updateMany({ where: { importBatchId: batchId, publicationStatus: 'DRAFT' }, data: { publicationStatus: 'PUBLISHED' } });
    return { published: count, skippedNoAnswer: 0 };
  }
  const questions = await prisma.pYQQuestion.findMany({ where: { id: { in: recordIds }, publicationStatus: 'DRAFT' }, select: { id: true, format: true, correctOptionId: true } });
  const ready = questions.filter((question) => question.format === 'DESCRIPTIVE' || question.correctOptionId);
  const { count } = await prisma.pYQQuestion.updateMany({ where: { id: { in: ready.map((question) => question.id) } }, data: { verificationStatus: 'VERIFIED', publicationStatus: 'PUBLISHED' } });
  return { published: count, skippedNoAnswer: questions.length - ready.length };
}
