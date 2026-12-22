import { uuidParams } from '../../lib/uuidParams';
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma';
import { auditAttempts } from '../practice/audit';
import { loadAttemptRows } from '../practice/attemptRows';
import { maskEmail, parseSearch } from './users/listing';
import type { AuthRequest } from '../../middleware/auth';
import { recordStudentView } from '../audit/access';

const router = uuidParams(Router());

/** The older list: accounts with how many PYQ answers each has saved. E-mail is masked and a search needs 3 or more characters, as in /admin/users. Never returns password hashes. */
router.get('/students', async (req, res, next) => {
  try {
    const q = parseSearch(req.query.q);
    if (typeof q !== 'string') return res.status(400).json({ success: false, error: { message: q.error } });
    const users = await prisma.user.findMany({
      where: q ? { OR: [{ email: { contains: q, mode: 'insensitive' } }, { name: { contains: q, mode: 'insensitive' } }] } : {},
      orderBy: { createdAt: 'desc' }, take: 50, select: { id: true, name: true, email: true, role: true, createdAt: true },
    });
    const counts = await prisma.questionAttempt.groupBy({ by: ['userId'], where: { userId: { in: users.map((user) => user.id) } }, _count: { _all: true } });
    const byUser = new Map(counts.map((row) => [row.userId, row._count._all]));
    res.json({ success: true, data: users.map((user) => ({ ...user, email: maskEmail(user.email), answers: byUser.get(user.id) ?? 0 })) });
  } catch (error) { next(error); }
});

router.get('/students/:id/audit', async (req, res, next) => {
  try {
    const id = z.string().uuid().parse(req.params.id);
    const user = await prisma.user.findUnique({ where: { id }, select: { id: true, name: true, email: true, role: true, createdAt: true } });
    if (!user) return res.status(404).json({ success: false, error: { message: 'Student not found' } });
    const { rows } = await loadAttemptRows(id);
    await recordStudentView((req as AuthRequest).user!.id, id, 'answers');
    res.json({ success: true, data: { user, ...auditAttempts(rows) } });
  } catch (error) { next(error); }
});

export default router;
