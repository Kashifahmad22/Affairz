import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma';
import { publicNewsSelect, publicPyqSelect, publishedNewsWhere, publishedPyqWhere, withLicensedText } from '../../lib/publicProjections';

const router = Router();
const publicMapping = {
  where: { pyqQuestion: publishedPyqWhere },
  select: { relevanceNote: true, relevanceStrength: true, examinationId: true, pyqQuestion: { select: publicPyqSelect } },
} as const;

router.get('/', async (req, res, next) => {
  try {
    const page = Math.max(Number(req.query.page) || 1, 1);
    const pageSize = Math.min(Math.max(Number(req.query.pageSize) || 20, 1), 50);
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const where = {
      ...publishedNewsWhere,
      ...(search ? { OR: [{ headlineEn: { contains: search, mode: 'insensitive' as const } }, { headlineHi: { contains: search, mode: 'insensitive' as const } }] } : {}),
    };
    const [items, total] = await Promise.all([
      prisma.currentAffair.findMany({ where, orderBy: { publishedAt: 'desc' }, skip: (page - 1) * pageSize, take: pageSize, select: publicNewsSelect }),
      prisma.currentAffair.count({ where }),
    ]);
    res.json({ success: true, data: items, meta: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } });
  } catch (error) { next(error); }
});

router.get('/:id', async (req, res, next) => {
  try {
    const item = await prisma.currentAffair.findFirst({
      where: { id: req.params.id, ...publishedNewsWhere },
      select: { ...publicNewsSelect, examinations: { include: { examination: true } }, mappings: publicMapping, sourceText: true, practiceQuestions: { orderBy: { position: 'asc' }, select: { id: true, format: true, questionEn: true, options: true, aiDrafted: true } } },
    });
    if (!item) return res.status(404).json({ success: false, error: { message: 'Current affair not found' } });
    const { sourceText, ...article } = item;
    res.json({ success: true, data: withLicensedText(article, sourceText) });
  } catch (error) { next(error); }
});

/** Checks one answer to an AI-drafted practice question. The key is revealed only in the reply to an attempt, and only for published articles. */
router.post('/practice/:questionId/check', async (req, res, next) => {
  try {
    const { label } = z.object({ label: z.string().min(1).max(3) }).parse(req.body);
    const question = await prisma.newsPracticeQuestion.findFirst({ where: { id: z.string().uuid().parse(req.params.questionId), currentAffair: publishedNewsWhere } });
    if (!question) return res.status(404).json({ success: false, error: { message: 'Practice question not found' } });
    res.json({ success: true, data: { correct: label === question.correctLabel, correctLabel: question.correctLabel, explanationEn: question.explanationEn } });
  } catch (error) { next(error); }
});

router.get('/:id/related-pyqs', async (req, res, next) => {
  try {
    const mappings = await prisma.newsPYQMapping.findMany({
      where: { currentAffairId: req.params.id, currentAffair: publishedNewsWhere, ...publicMapping.where },
      select: publicMapping.select,
    });
    res.json({ success: true, data: mappings });
  } catch (error) { next(error); }
});

export default router;
