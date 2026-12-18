import { uuidParams } from '../../lib/uuidParams';
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma';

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
  try { const input = z.object({ nameEn: z.string().min(1), nameHi: z.string().optional().nullable(), examinationIds }).parse(req.body); const subject = await prisma.subject.create({ data: { nameEn: input.nameEn, nameHi: input.nameHi, examinations: { create: input.examinationIds.map((examinationId) => ({ examinationId })) } }, include: { topics: true, examinations: { include: { examination: true } } } }); res.status(201).json({ success: true, data: subject }); } catch (error) { next(error); }
});
adminCatalogRouter.patch('/subjects/:id', async (req, res, next) => {
  try { const input = z.object({ nameEn: z.string().min(1).optional(), nameHi: z.string().optional().nullable(), examinationIds: examinationIds.optional() }).parse(req.body); const subject = await prisma.subject.update({ where: { id: id.parse(req.params.id) }, data: { nameEn: input.nameEn, nameHi: input.nameHi, ...(input.examinationIds ? { examinations: { deleteMany: {}, create: input.examinationIds.map((examinationId) => ({ examinationId })) } } : {}) }, include: { topics: true, examinations: { include: { examination: true } } } }); res.json({ success: true, data: subject }); } catch (error) { next(error); }
});
adminCatalogRouter.post('/topics', async (req, res, next) => {
  try { const input = z.object({ subjectId: id, nameEn: z.string().min(1), nameHi: z.string().optional().nullable() }).parse(req.body); const topic = await prisma.topic.create({ data: input }); res.status(201).json({ success: true, data: topic }); } catch (error) { next(error); }
});
adminCatalogRouter.patch('/topics/:id', async (req, res, next) => {
  try { const input = z.object({ subjectId: id.optional(), nameEn: z.string().min(1).optional(), nameHi: z.string().optional().nullable() }).parse(req.body); const topic = await prisma.topic.update({ where: { id: id.parse(req.params.id) }, data: input }); res.json({ success: true, data: topic }); } catch (error) { next(error); }
});

export default router;
