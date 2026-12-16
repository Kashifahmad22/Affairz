import { Router } from 'express';
import { prisma } from '../../lib/prisma';
import { publicPyqSelect, publishedPyqWhere } from '../../lib/publicProjections';

const router = Router();

router.get('/', async (req, res, next) => {
  try {
    const page = Math.max(Number(req.query.page) || 1, 1);
    const pageSize = Math.min(Math.max(Number(req.query.pageSize) || 20, 1), 50);
    const year = req.query.year ? Number(req.query.year) : undefined;
    const where = { ...publishedPyqWhere, paper: year ? { year } : undefined };
    const [items, total] = await Promise.all([
      prisma.pYQQuestion.findMany({ where, orderBy: { paper: { year: 'desc' } }, skip: (page - 1) * pageSize, take: pageSize, select: publicPyqSelect }),
      prisma.pYQQuestion.count({ where }),
    ]);
    res.json({ success: true, data: items, meta: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } });
  } catch (error) { next(error); }
});

router.get('/:id', async (req, res, next) => {
  try {
    const item = await prisma.pYQQuestion.findFirst({ where: { id: req.params.id, ...publishedPyqWhere }, select: publicPyqSelect });
    if (!item) return res.status(404).json({ success: false, error: { message: 'PYQ not found' } });
    res.json({ success: true, data: item });
  } catch (error) { next(error); }
});

export default router;
