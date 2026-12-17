import { Router } from 'express';
import { z } from 'zod';
import { httpUrl } from '../../lib/httpUrl';
import { Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma';

const router = Router();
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

router.get('/', async (req, res, next) => { try { const search = typeof req.query.search === 'string' ? req.query.search : undefined; const status = typeof req.query.status === 'string' ? req.query.status as 'DRAFT' | 'PENDING_REVIEW' | 'VERIFIED' | 'REJECTED' : undefined; const publicationStatus = typeof req.query.publicationStatus === 'string' ? req.query.publicationStatus as 'DRAFT' | 'PUBLISHED' | 'ARCHIVED' : undefined; const category = typeof req.query.category === 'string' ? req.query.category : undefined; const examinationId = typeof req.query.examinationId === 'string' ? req.query.examinationId : undefined; const items = await prisma.currentAffair.findMany({ where: { status, publicationStatus, category, examinations: examinationId ? { some: { examinationId } } : undefined, OR: search ? [{ headlineEn: { contains: search, mode: 'insensitive' } }, { headlineHi: { contains: search, mode: 'insensitive' } }] : undefined }, orderBy: { updatedAt: 'desc' }, include }); res.json({ success: true, data: items }); } catch (error) { next(error); } });
router.post('/', async (req, res, next) => { try { const input = articleSchema.parse(req.body); const sourceName = await resolveSourceName(input); const item = await prisma.currentAffair.create({ data: { headlineEn: input.headlineEn, headlineHi: input.headlineHi, summaryEn: input.summaryEn, summaryHi: input.summaryHi, contentEn: input.contentEn, contentHi: input.contentHi, importantFacts: input.importantFacts ?? undefined, category: input.category, sourceName, sourceId: input.sourceId, originalUrl: input.originalUrl, sourceText: input.sourceText, ...(input.contentKind ? { contentKind: input.contentKind } : {}), sourceUrl: input.sourceUrl, publishedAt: input.publishedAt, status: input.status ?? 'DRAFT', publicationStatus: input.publicationStatus ?? 'DRAFT', ...createRelationData(input) }, include }); res.status(201).json({ success: true, data: item }); } catch (error) { next(error); } });
router.patch('/:id', async (req, res, next) => {
  try {
    const input = articleSchema.partial().parse(req.body);
    const { subjectIds, topicIds, examinationIds, importantFacts, ...fields } = input;
    if (fields.sourceId && !fields.sourceName) fields.sourceName = await resolveSourceName(fields);
    const data = { ...fields, ...(importantFacts !== undefined ? { importantFacts: importantFacts ?? Prisma.DbNull } : {}), ...updateRelationData({ subjectIds, topicIds, examinationIds }) };
    const item = await prisma.currentAffair.update({ where: { id: id.parse(req.params.id) }, data, include });
    res.json({ success: true, data: item });
  } catch (error) { next(error); }
});
router.delete('/:id', async (req, res, next) => { try { await prisma.currentAffair.update({ where: { id: id.parse(req.params.id) }, data: { publicationStatus: 'ARCHIVED' } }); res.status(204).send(); } catch (error) { next(error); } });
router.post('/:id/verify', async (req, res, next) => { try { const item = await prisma.currentAffair.update({ where: { id: id.parse(req.params.id) }, data: { status: 'VERIFIED' }, include }); res.json({ success: true, data: item }); } catch (error) { next(error); } });
router.post('/:id/publish', async (req, res, next) => { try { const item = await prisma.currentAffair.update({ where: { id: id.parse(req.params.id) }, data: { status: 'VERIFIED', publicationStatus: 'PUBLISHED' }, include }); res.json({ success: true, data: item }); } catch (error) { next(error); } });
router.delete('/practice-questions/:id', async (req, res, next) => { try { await prisma.newsPracticeQuestion.delete({ where: { id: id.parse(req.params.id) } }); res.status(204).send(); } catch (error) { next(error); } });
export default router;
