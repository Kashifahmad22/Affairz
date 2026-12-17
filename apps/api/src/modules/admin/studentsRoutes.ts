import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma';
import { auditAttempts } from '../practice/audit';

const router = Router();

/** Accounts with how many answers each has saved, so an admin can pick one to audit. Never returns password hashes. */
router.get('/students', async (req, res, next) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 80) : '';
    const users = await prisma.user.findMany({
      where: q ? { OR: [{ email: { contains: q, mode: 'insensitive' } }, { name: { contains: q, mode: 'insensitive' } }] } : {},
      orderBy: { createdAt: 'desc' }, take: 50, select: { id: true, name: true, email: true, role: true, createdAt: true },
    });
    const counts = await prisma.questionAttempt.groupBy({ by: ['userId'], where: { userId: { in: users.map((user) => user.id) } }, _count: { _all: true } });
    const byUser = new Map(counts.map((row) => [row.userId, row._count._all]));
    res.json({ success: true, data: users.map((user) => ({ ...user, answers: byUser.get(user.id) ?? 0 })) });
  } catch (error) { next(error); }
});

router.get('/students/:id/audit', async (req, res, next) => {
  try {
    const id = z.string().uuid().parse(req.params.id);
    const user = await prisma.user.findUnique({ where: { id }, select: { id: true, name: true, email: true, role: true, createdAt: true } });
    if (!user) return res.status(404).json({ success: false, error: { message: 'Student not found' } });
    const rows = await prisma.questionAttempt.findMany({
      where: { userId: id }, orderBy: { createdAt: 'desc' }, take: 20000,
      select: { id: true, createdAt: true, mode: true, isCorrect: true, selectedOptionId: true, points: true, pyqQuestion: { select: { id: true, questionEn: true, questionNumber: true, subject: { select: { nameEn: true } }, paper: { select: { id: true, paperName: true, year: true, marksPerQuestion: true, negativeMarks: true } } } } },
    });
    res.json({ success: true, data: { user, ...auditAttempts(rows) } });
  } catch (error) { next(error); }
});

export default router;
