import { uuidParams } from '../../lib/uuidParams';
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma';
import type { AuthRequest } from '../../middleware/auth';
import { audited } from '../audit/record';
import { fieldNames } from '../audit/metadata';

const router = uuidParams(Router());
/** Admin catalog management; mount behind requireAuth + requireAdmin at /api/v1/admin. */
export const adminCatalogRouter = uuidParams(Router());
const id = z.string().uuid();
const examinationIds = z.array(id).default([]);

router.get('/examinations', async (_req, res, next) => {
  try { res.json({ success: true, data: await prisma.examination.findMany({ orderBy: { name: 'asc' } }) }); } catch (error) { next(error); }
});
router.get('/subjects', async (_req, res, next) => {
  try { res.json({ success: true, data: await prisma.subject.findMany({ orderBy: { nameEn: 'asc' }, include: { topics: true, examinations: { include: { examination: true } } } }) }); } catch (error) { next(error); }
});
router.get('/topics', async (req, res, next) => {
  try { const subjectId = typeof req.query.subjectId === 'string' ? id.parse(req.query.subjectId) : undefined; res.json({ success: true, data: await prisma.topic.findMany({ where: subjectId ? { subjectId } : undefined, orderBy: { nameEn: 'asc' }, include: { subject: true } }) }); } catch (error) { next(error); }
});

adminCatalogRouter.post('/subjects', async (req, res, next) => {
  try { const input = z.object({ nameEn: z.string().min(1), nameHi: z.string().optional().nullable(), examinationIds }).parse(req.body); const subject = await audited((req as AuthRequest).user!, (tx) => tx.subject.create({ data: { nameEn: input.nameEn, nameHi: input.nameHi, examinations: { create: input.examinationIds.map((examinationId) => ({ examinationId })) } }, include: { topics: true, examinations: { include: { examination: true } } } }), (created) => ({ action: 'subject.create', entityType: 'subject', entityId: created.id, metadata: { examinationCount: input.examinationIds.length } })); res.status(201).json({ success: true, data: subject }); } catch (error) { next(error); }
});
adminCatalogRouter.patch('/subjects/:id', async (req, res, next) => {
  try { const input = z.object({ nameEn: z.string().min(1).optional(), nameHi: z.string().optional().nullable(), examinationIds: examinationIds.optional() }).parse(req.body); const subjectId = id.parse(req.params.id); const subject = await audited((req as AuthRequest).user!, (tx) => tx.subject.update({ where: { id: subjectId }, data: { nameEn: input.nameEn, nameHi: input.nameHi, ...(input.examinationIds ? { examinations: { deleteMany: {}, create: input.examinationIds.map((examinationId) => ({ examinationId })) } } : {}) }, include: { topics: true, examinations: { include: { examination: true } } } }), () => ({ action: 'subject.update', entityType: 'subject', entityId: subjectId, metadata: { fields: fieldNames(input) } })); res.json({ success: true, data: subject }); } catch (error) { next(error); }
});
adminCatalogRouter.post('/topics', async (req, res, next) => {
  try { const input = z.object({ subjectId: id, nameEn: z.string().min(1), nameHi: z.string().optional().nullable() }).parse(req.body); const topic = await audited((req as AuthRequest).user!, (tx) => tx.topic.create({ data: input }), (created) => ({ action: 'topic.create', entityType: 'topic', entityId: created.id, metadata: { subjectId: created.subjectId } })); res.status(201).json({ success: true, data: topic }); } catch (error) { next(error); }
});
adminCatalogRouter.patch('/topics/:id', async (req, res, next) => {
  try { const input = z.object({ subjectId: id.optional(), nameEn: z.string().min(1).optional(), nameHi: z.string().optional().nullable() }).parse(req.body); const topicId = id.parse(req.params.id); const topic = await audited((req as AuthRequest).user!, (tx) => tx.topic.update({ where: { id: topicId }, data: input }), () => ({ action: 'topic.update', entityType: 'topic', entityId: topicId, metadata: { fields: fieldNames(input) } })); res.json({ success: true, data: topic }); } catch (error) { next(error); }
});

export default router;
