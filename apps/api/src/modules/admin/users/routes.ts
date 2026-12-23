import type { Prisma } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../../lib/prisma';
import { uuidParams } from '../../../lib/uuidParams';
import { buildProgress } from '../../practice/progress';
import { loadAttemptRows } from '../../practice/attemptRows';
import type { AuthRequest } from '../../../middleware/auth';
import { recordStudentView } from '../../audit/access';
import { ADMIN_LEVEL_ROLES } from '../../auth/permissions';
import { decodeCursor, encodeCursor, maskEmail, parseLimit, parseNeverAnswered, parseSearch } from './listing';

const router = uuidParams(Router());
const IST_OFFSET_MINUTES = 330;
const bad = (message: string) => ({ success: false, error: { message } });

const latest = (a: Date | null | undefined, b: Date | null | undefined) => (a && b ? (a > b ? a : b) : a ?? b ?? null);

/** Answer, bookmark and last-answered figures for a set of users, read with indexed lookups on the user ids only. */
async function activityFor(ids: string[]) {
  const [pyq, news, pyqMarks, articleMarks] = await Promise.all([
    prisma.questionAttempt.groupBy({ by: ['userId'], where: { userId: { in: ids } }, _count: { _all: true }, _max: { createdAt: true } }),
    prisma.newsQuestionAttempt.groupBy({ by: ['userId'], where: { userId: { in: ids } }, _count: { _all: true }, _max: { createdAt: true } }),
    prisma.userBookmark.groupBy({ by: ['userId'], where: { userId: { in: ids } }, _count: { _all: true } }),
    prisma.currentAffairBookmark.groupBy({ by: ['userId'], where: { userId: { in: ids } }, _count: { _all: true } }),
  ]);
  const by = <T extends { userId: string }>(rows: T[]) => new Map(rows.map((row) => [row.userId, row]));
  const [p, n, pm, am] = [by(pyq), by(news), by(pyqMarks), by(articleMarks)];
  return (id: string) => ({
    answers: { pyq: p.get(id)?._count._all ?? 0, currentAffairs: n.get(id)?._count._all ?? 0 },
    bookmarks: { pyq: pm.get(id)?._count._all ?? 0, articles: am.get(id)?._count._all ?? 0 },
    lastAnsweredAt: latest(p.get(id)?._max.createdAt, n.get(id)?._max.createdAt)?.toISOString() ?? null,
  });
}

/**
 * Accounts, newest first, with what each has done. Pages by cursor (default 50, at most 100). E-mail is masked in every list, searched or not, so a search
 * cannot be used to read addresses out; the full address appears only on the one account an admin selects (summary and audit). A search needs 3 or more
 * characters. `neverAnswered=true` keeps accounts with no answer in either table. Never returns password hashes.
 */
router.get('/', async (req, res, next) => {
  try {
    const limit = parseLimit(req.query.limit);
    if (typeof limit !== 'number') return res.status(400).json(bad(limit.error));
    const role = req.query.role;
    if (role !== undefined && role !== 'STUDENT' && role !== 'ADMIN') return res.status(400).json(bad('role must be STUDENT or ADMIN'));
    const cursor = req.query.cursor === undefined ? undefined : decodeCursor(req.query.cursor);
    if (cursor === null) return res.status(400).json(bad('cursor is not valid'));
    const q = parseSearch(req.query.q);
    if (typeof q !== 'string') return res.status(400).json(bad(q.error));
    const never = parseNeverAnswered(req.query.neverAnswered);
    if (typeof never !== 'boolean') return res.status(400).json(bad(never.error));
    if (req.query.disabled !== undefined && req.query.disabled !== 'true') return res.status(400).json(bad('disabled must be true'));
    const filter: Prisma.UserWhereInput = {
      ...(role === 'ADMIN' ? { role: { in: [...ADMIN_LEVEL_ROLES] } } : role ? { role } : {}),
      ...(req.query.disabled === 'true' ? { disabledAt: { not: null } } : {}),
      ...(never ? { attempts: { none: {} }, newsAttempts: { none: {} } } : {}),
      ...(q ? { OR: [{ email: { contains: q, mode: 'insensitive' as const } }, { name: { contains: q, mode: 'insensitive' as const } }] } : {}),
    };
    const after = cursor ? { OR: [{ createdAt: { lt: cursor.at } }, { createdAt: cursor.at, id: { lt: cursor.id } }] } : {};
    const [rows, total] = await Promise.all([
      prisma.user.findMany({ where: { AND: [filter, after] }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: limit + 1, select: { id: true, name: true, email: true, role: true, createdAt: true, disabledAt: true } }),
      prisma.user.count({ where: filter }),
    ]);
    const page = rows.slice(0, limit);
    const activity = await activityFor(page.map((user) => user.id));
    const last = page[page.length - 1];
    res.json({
      success: true,
      data: page.map((user) => ({ id: user.id, name: user.name, email: maskEmail(user.email), emailMasked: true, role: user.role, disabled: user.disabledAt !== null, createdAt: user.createdAt.toISOString(), ...activity(user.id) })),
      meta: { total, limit, nextCursor: rows.length > limit && last ? encodeCursor({ at: last.createdAt, id: last.id }) : null },
    });
  } catch (error) { next(error); }
});

/**
 * One account's learning in counts: the same figures the student sees on their own Progress page (first answer per question counts, marks
 * from the paper's scheme), without the list of recent questions. Read-only. The per-answer working stays in /admin/students/:id/audit.
 */
router.get('/:id/summary', async (req, res, next) => {
  try {
    const id = z.string().uuid().parse(req.params.id);
    const user = await prisma.user.findUnique({ where: { id }, select: { id: true, name: true, email: true, role: true, createdAt: true, disabledAt: true } });
    if (!user) return res.status(404).json(bad('Student not found'));
    const [{ rows, truncated }, activity] = await Promise.all([loadAttemptRows(id), activityFor([id])]);
    const { recent: _recent, days: _days, ...progress } = buildProgress(rows, IST_OFFSET_MINUTES);
    await recordStudentView((req as AuthRequest).user!.id, id, 'summary');
    res.json({ success: true, data: { user: { ...user, createdAt: user.createdAt.toISOString(), disabledAt: user.disabledAt ? user.disabledAt.toISOString() : null }, ...activity(id), progress, timeZone: 'Asia/Kolkata', truncated } });
  } catch (error) { next(error); }
});

export default router;
