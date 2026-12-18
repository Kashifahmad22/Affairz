import { uuidParams } from '../../lib/uuidParams';
import { Router } from 'express';
import { z } from 'zod';
import { httpUrl } from '../../lib/httpUrl';
import { Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { practiceQuestionSchema } from '../imports/format';
import { questionMixesLanguages } from '../../lib/language';
import { incompleteQuestionReason } from '../../lib/questionShape';
import { assertClassification, effectiveClassification, sendClassificationError } from './classification';

const router = uuidParams(Router());
const id = z.string().uuid();
const articleSchema = z.object({
  headlineEn: z.string().min(1).max(300), headlineHi: z.string().max(300).optional().nullable(),
  summaryEn: z.string().min(1), summaryHi: z.string().optional().nullable(),
  contentEn: z.string().min(1), contentHi: z.string().optional().nullable(),
  importantFacts: z.array(z.string()).optional().nullable(), category: z.string().max(100).optional().nullable(),
  sourceName: z.string().min(1).max(200).optional(), sourceUrl: httpUrl.optional().nullable(),
  sourceId: z.string().uuid().optional().nullable(), originalUrl: httpUrl.optional().nullable(),
  contentKind: z.enum(['EDITORIAL', 'NEWS', 'EXPLAINER']).optional(), sourceText: z.string().optional().nullable(),
  publishedAt: z.coerce.date(), status: z.enum(['DRAFT', 'PENDING_REVIEW', 'VERIFIED', 'REJECTED']).optional(),
  publicationStatus: z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']).optional(),
  subjectIds: z.array(id).default([]), topicIds: z.array(id).default([]), examinationIds: z.array(id).default([]),
});
const include = { subjects: { include: { subject: true } }, topics: { include: { topic: true } }, examinations: { include: { examination: true } } } as const;

const createRelationData = (input: z.infer<typeof articleSchema>) => ({
  subjects: { create: input.subjectIds.map((subjectId) => ({ subjectId })) },
  topics: { create: input.topicIds.map((topicId) => ({ topicId })) },
  examinations: { create: input.examinationIds.map((examinationId) => ({ examinationId })) },
});
// Replaces only the relation types present in the update; omitted ones stay untouched.
const updateRelationData = (input: { subjectIds?: string[]; topicIds?: string[]; examinationIds?: string[] }) => ({
  ...(input.subjectIds ? { subjects: { deleteMany: {}, create: input.subjectIds.map((subjectId) => ({ subjectId })) } } : {}),
  ...(input.topicIds ? { topics: { deleteMany: {}, create: input.topicIds.map((topicId) => ({ topicId })) } } : {}),
  ...(input.examinationIds ? { examinations: { deleteMany: {}, create: input.examinationIds.map((examinationId) => ({ examinationId })) } } : {}),
});

// sourceName is required unless a sourceId is given, in which case it defaults to the source's name.
async function resolveSourceName(input: { sourceId?: string | null; sourceName?: string }) {
  if (input.sourceName) return input.sourceName;
  if (!input.sourceId) throw new z.ZodError([{ code: 'custom', path: ['sourceName'], message: 'sourceName or sourceId is required' }]);
  return (await prisma.source.findUniqueOrThrow({ where: { id: input.sourceId } })).name;
}

// These come first: '/:id/publish' below would otherwise take '/question-drafts/publish' for an article id.
// ---- Question drafts: extra AI-written questions for articles that are already published. They stay hidden until an admin publishes them. ----
const questionDraftsDocument = z.object({ kind: z.literal('ARTICLE_QUESTIONS'), items: z.array(z.object({ headlineEn: z.string().min(1).max(300), practiceQuestions: z.array(practiceQuestionSchema).max(6) })).max(500) });
const normal = (text: string) => text.replace(/\s+/g, ' ').trim().toLowerCase();

router.post('/question-drafts', async (req, res, next) => {
  try {
    const doc = questionDraftsDocument.parse(req.body);
    const articles = await prisma.currentAffair.findMany({ where: { headlineEn: { in: doc.items.map((item) => item.headlineEn), mode: 'insensitive' } }, select: { id: true, headlineEn: true, practiceQuestions: { select: { questionEn: true, position: true } } } });
    const byHeadline = new Map(articles.map((article) => [article.headlineEn.toLowerCase(), article]));
    let added = 0; let duplicates = 0; const unmatched: string[] = [];
    for (const item of doc.items) {
      const article = byHeadline.get(item.headlineEn.toLowerCase());
      if (!article) { unmatched.push(item.headlineEn); continue; }
      const seen = new Set(article.practiceQuestions.map((question) => normal(question.questionEn)));
      let position = article.practiceQuestions.reduce((max, question) => Math.max(max, question.position), -1) + 1;
      for (const question of item.practiceQuestions) {
        if (seen.has(normal(question.questionEn))) { duplicates++; continue; }
        seen.add(normal(question.questionEn));
        await prisma.newsPracticeQuestion.create({ data: { currentAffairId: article.id, position: position++, format: question.format, questionEn: question.questionEn, options: question.options, correctLabel: question.correctLabel, explanationEn: question.explanationEn, aiDrafted: true, published: false } });
        added++;
      }
    }
    res.status(201).json({ success: true, data: { added, duplicates, unmatched: unmatched.slice(0, 20), unmatchedCount: unmatched.length } });
  } catch (error) { next(error); }
});

router.get('/question-drafts', async (req, res, next) => {
  try {
    const page = Math.max(Number(req.query.page) || 1, 1);
    const pageSize = 10;
    const where = { published: false };
    const [rows, total] = await Promise.all([
      prisma.newsPracticeQuestion.findMany({ where, orderBy: [{ createdAt: 'asc' }, { position: 'asc' }], skip: (page - 1) * pageSize, take: pageSize, select: { id: true, format: true, questionEn: true, options: true, correctLabel: true, explanationEn: true, currentAffair: { select: { id: true, headlineEn: true, publishedAt: true } } } }),
      prisma.newsPracticeQuestion.count({ where }),
    ]);
    res.json({ success: true, data: rows, meta: { page, pageSize, total, totalPages: Math.max(Math.ceil(total / pageSize), 1) } });
  } catch (error) { next(error); }
});

/** Practice questions, live or draft, that need fixing: Indian-script words in the English text, or a match/chronology question that lost its lists. */
router.get('/question-audit', async (_req, res, next) => {
  try {
    const rows = await prisma.newsPracticeQuestion.findMany({ select: { id: true, format: true, published: true, questionEn: true, options: true, correctLabel: true, explanationEn: true, currentAffair: { select: { id: true, headlineEn: true } } }, orderBy: [{ createdAt: 'asc' }, { position: 'asc' }] });
    const flagged = rows.flatMap((row) => { const problem = questionMixesLanguages(row) ? 'Hindi or other Indian-script words in the English text' : incompleteQuestionReason(row); return problem ? [{ ...row, problem }] : []; });
    res.json({ success: true, data: flagged, meta: { checked: rows.length, flagged: flagged.length } });
  } catch (error) { next(error); }
});

router.post('/practice-questions/bulk-delete', async (req, res, next) => {
  try {
    const { ids } = z.object({ ids: z.array(z.string().uuid()).min(1).max(500) }).parse(req.body);
    const result = await prisma.newsPracticeQuestion.deleteMany({ where: { id: { in: ids } } });
    res.json({ success: true, data: { deleted: result.count } });
  } catch (error) { next(error); }
});

const draftSelection = z.union([z.object({ all: z.literal(true) }), z.object({ ids: z.array(z.string().uuid()).min(1).max(200) })]);
const draftWhere = (selection: z.infer<typeof draftSelection>) => ({ published: false, ...('ids' in selection ? { id: { in: selection.ids } } : {}) });

router.post('/question-drafts/publish', async (req, res, next) => {
  try { const result = await prisma.newsPracticeQuestion.updateMany({ where: draftWhere(draftSelection.parse(req.body)), data: { published: true } }); res.json({ success: true, data: { published: result.count } }); } catch (error) { next(error); }
});

router.post('/question-drafts/discard', async (req, res, next) => {
  try { const result = await prisma.newsPracticeQuestion.deleteMany({ where: draftWhere(draftSelection.parse(req.body)) }); res.json({ success: true, data: { discarded: result.count } }); } catch (error) { next(error); }
});

router.get('/', async (req, res, next) => { try { const search = typeof req.query.search === 'string' ? req.query.search : undefined; const status = typeof req.query.status === 'string' ? req.query.status as 'DRAFT' | 'PENDING_REVIEW' | 'VERIFIED' | 'REJECTED' : undefined; const publicationStatus = typeof req.query.publicationStatus === 'string' ? req.query.publicationStatus as 'DRAFT' | 'PUBLISHED' | 'ARCHIVED' : undefined; const category = typeof req.query.category === 'string' ? req.query.category : undefined; const examinationId = typeof req.query.examinationId === 'string' ? req.query.examinationId : undefined; const items = await prisma.currentAffair.findMany({ where: { status, publicationStatus, category, examinations: examinationId ? { some: { examinationId } } : undefined, OR: search ? [{ headlineEn: { contains: search, mode: 'insensitive' } }, { headlineHi: { contains: search, mode: 'insensitive' } }] : undefined }, orderBy: { updatedAt: 'desc' }, include }); res.json({ success: true, data: items }); } catch (error) { next(error); } });
router.post('/', async (req, res, next) => { try { const input = articleSchema.parse(req.body); await assertClassification(input); const sourceName = await resolveSourceName(input); const item = await prisma.currentAffair.create({ data: { headlineEn: input.headlineEn, headlineHi: input.headlineHi, summaryEn: input.summaryEn, summaryHi: input.summaryHi, contentEn: input.contentEn, contentHi: input.contentHi, importantFacts: input.importantFacts ?? undefined, category: input.category, sourceName, sourceId: input.sourceId, originalUrl: input.originalUrl, sourceText: input.sourceText, ...(input.contentKind ? { contentKind: input.contentKind } : {}), sourceUrl: input.sourceUrl, publishedAt: input.publishedAt, status: input.status ?? 'DRAFT', publicationStatus: input.publicationStatus ?? 'DRAFT', ...createRelationData(input) }, include }); res.status(201).json({ success: true, data: item }); } catch (error) { if (!sendClassificationError(res, error)) next(error); } });
router.patch('/:id', async (req, res, next) => {
  try {
    const input = articleSchema.partial().parse(req.body);
    const { subjectIds, topicIds, examinationIds, importantFacts, ...fields } = input;
    const articleId = id.parse(req.params.id);
    if (subjectIds || topicIds || examinationIds) await assertClassification(await effectiveClassification(articleId, { subjectIds, topicIds, examinationIds }));
    if (fields.sourceId && !fields.sourceName) fields.sourceName = await resolveSourceName(fields);
    const data = { ...fields, ...(importantFacts !== undefined ? { importantFacts: importantFacts ?? Prisma.DbNull } : {}), ...updateRelationData({ subjectIds, topicIds, examinationIds }) };
    const item = await prisma.currentAffair.update({ where: { id: articleId }, data, include });
    res.json({ success: true, data: item });
  } catch (error) { if (!sendClassificationError(res, error)) next(error); }
});
router.delete('/:id', async (req, res, next) => { try { await prisma.currentAffair.update({ where: { id: id.parse(req.params.id) }, data: { publicationStatus: 'ARCHIVED' } }); res.status(204).send(); } catch (error) { next(error); } });
router.post('/:id/verify', async (req, res, next) => { try { const item = await prisma.currentAffair.update({ where: { id: id.parse(req.params.id) }, data: { status: 'VERIFIED' }, include }); res.json({ success: true, data: item }); } catch (error) { next(error); } });
router.post('/:id/publish', async (req, res, next) => { try { const item = await prisma.currentAffair.update({ where: { id: id.parse(req.params.id) }, data: { status: 'VERIFIED', publicationStatus: 'PUBLISHED' }, include }); res.json({ success: true, data: item }); } catch (error) { next(error); } });
router.delete('/practice-questions/:id', async (req, res, next) => { try { await prisma.newsPracticeQuestion.delete({ where: { id: id.parse(req.params.id) } }); res.status(204).send(); } catch (error) { next(error); } });
export default router;
