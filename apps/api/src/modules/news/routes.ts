import { Router } from 'express';
import { prisma } from '../../lib/prisma';
import { publicPyqSelect, publishedNewsWhere, publishedPyqWhere } from '../../lib/publicProjections';

const router = Router();
const taxonomy = { subjects: { include: { subject: true } }, topics: { include: { topic: true } } } as const;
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
      prisma.currentAffair.findMany({ where, orderBy: { publishedAt: 'desc' }, skip: (page - 1) * pageSize, take: pageSize, include: taxonomy }),
      prisma.currentAffair.count({ where }),
    ]);
    res.json({ success: true, data: items, meta: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } });
  } catch (error) { next(error); }
});

router.get('/:id', async (req, res, next) => {
  try {
    const item = await prisma.currentAffair.findFirst({
      where: { id: req.params.id, ...publishedNewsWhere },
      include: { ...taxonomy, examinations: { include: { examination: true } }, mappings: publicMapping },
    });
    if (!item) return res.status(404).json({ success: false, error: { message: 'Current affair not found' } });
    res.json({ success: true, data: item });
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
