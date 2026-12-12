import { Router } from 'express';
import { prisma } from '../../lib/prisma';

const router = Router();
const publishedWhere = { verificationStatus: 'VERIFIED' as const, publicationStatus: 'PUBLISHED' as const };
const publicSelect = { id: true, paperId: true, subjectId: true, topicId: true, questionNumber: true, originalLanguage: true, format: true, questionEn: true, questionHi: true, explanationEn: true, explanationHi: true, sourceDocument: true, options: true, paper: { include: { examination: true } }, subject: true, topic: true } as const;

router.get('/', async (req, res, next) => { try { const page = Math.max(Number(req.query.page) || 1, 1); const pageSize = Math.min(Math.max(Number(req.query.pageSize) || 20, 1), 50); const year = req.query.year ? Number(req.query.year) : undefined; const where = { ...publishedWhere, paper: year ? { year } : undefined }; const [items, total] = await Promise.all([prisma.pYQQuestion.findMany({ where, orderBy: { paper: { year: 'desc' } }, skip: (page - 1) * pageSize, take: pageSize, select: publicSelect }), prisma.pYQQuestion.count({ where })]); res.json({ success: true, data: items, meta: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } }); } catch (error) { next(error); } });
router.get('/:id', async (req, res, next) => { try { const item = await prisma.pYQQuestion.findFirst({ where: { id: req.params.id, ...publishedWhere }, select: publicSelect }); if (!item) return res.status(404).json({ success: false, error: { message: 'PYQ not found' } }); res.json({ success: true, data: item }); } catch (error) { next(error); } });
export default router;
