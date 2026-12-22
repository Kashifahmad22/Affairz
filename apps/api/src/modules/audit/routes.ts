import type { Prisma } from '@prisma/client';
import { Router } from 'express';
import { prisma } from '../../lib/prisma';
import { decodeCursor, encodeCursor, parseLimit } from '../admin/users/listing';
import { parseAuditFilters } from './filters';

const router = Router();
const bad = (message: string) => ({ success: false, error: { message } });

/**
 * Who did what, newest first, 50 at a time by cursor. Read-only: no route here writes, and reading the log is not itself recorded. Shows the actor's name and id, never
 * an e-mail address. Mounted behind requireAuth and requireAdmin.
 */
router.get('/', async (req, res, next) => {
  try {
    const limit = parseLimit(req.query.limit);
    if (typeof limit !== 'number') return res.status(400).json(bad(limit.error));
    const filters = parseAuditFilters(req.query);
    if ('error' in filters) return res.status(400).json(bad(filters.error));
    const cursor = req.query.cursor === undefined ? null : decodeCursor(req.query.cursor);
    if (req.query.cursor !== undefined && !cursor) return res.status(400).json(bad('cursor is not valid'));
    const range = filters.from || filters.to ? { at: { ...(filters.from ? { gte: filters.from } : {}), ...(filters.to ? { lt: filters.to } : {}) } } : {};
    const where: Prisma.AuditLogWhereInput = {
      ...(filters.action ? { action: filters.action } : {}), ...(filters.actorId ? { actorId: filters.actorId } : {}),
      ...(filters.entityType ? { entityType: filters.entityType } : {}), ...(filters.entityId ? { entityId: filters.entityId } : {}), ...range,
      ...(cursor ? { OR: [{ at: { lt: cursor.at } }, { at: cursor.at, id: { lt: cursor.id } }] } : {}),
    };
    const rows = await prisma.auditLog.findMany({ where, orderBy: [{ at: 'desc' }, { id: 'desc' }], take: limit + 1 });
    const page = rows.slice(0, limit);
    const actorIds = [...new Set(page.flatMap((row) => (row.actorId ? [row.actorId] : [])))];
    const actors = new Map((await prisma.user.findMany({ where: { id: { in: actorIds } }, select: { id: true, name: true } })).map((user) => [user.id, user.name]));
    const last = page[page.length - 1];
    res.json({
      success: true,
      data: page.map((row) => ({ id: row.id, action: row.action, entityType: row.entityType, entityId: row.entityId, at: row.at.toISOString(), metadata: row.metadata, actor: row.actorId ? { id: row.actorId, name: actors.get(row.actorId) ?? null } : null })),
      meta: { limit, nextCursor: rows.length > limit && last ? encodeCursor({ at: last.at, id: last.id }) : null },
    });
  } catch (error) { next(error); }
});

export default router;
