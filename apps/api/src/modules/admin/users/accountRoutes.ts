import { Router, type RequestHandler } from 'express';
import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../../lib/prisma';
import { uuidParams } from '../../../lib/uuidParams';
import type { AuthRequest } from '../../../middleware/auth';
import { recordAudit } from '../../audit/record';
import { ADMIN_LEVEL_ROLES, isAdminLevel } from '../../auth/permissions';

const router = uuidParams(Router());
const fail = (status: number, message: string) => Object.assign(new Error(message), { status });
const bad = (message: string) => ({ success: false, error: { message } });

/** A short code, never free text, so nothing a person typed is stored with the action. */
export const DISABLE_REASONS = ['SPAM', 'ABUSE', 'COMPROMISED', 'OTHER'] as const;
const body = z.object({ reason: z.enum(DISABLE_REASONS).optional() }).strict();

/**
 * Disables or re-enables one account. The check and the write run in one transaction with every admin row locked, so two admins cannot disable each
 * other at the same moment and both succeed. Refused: disabling yourself, and disabling the last active admin. The audit row is written in the same
 * transaction. Nothing is deleted; answers, bookmarks and progress stay.
 */
export async function applyDisabled(tx: Prisma.TransactionClient, actorId: string, targetId: string, disable: boolean, reason?: string) {
  {
    await tx.$queryRaw`SELECT id FROM "User" WHERE role IN ('ADMIN', 'SUPER_ADMIN') ORDER BY id FOR UPDATE`;
    const target = await tx.user.findUnique({ where: { id: targetId }, select: { id: true, role: true, disabledAt: true } });
    if (!target) throw fail(404, 'Account not found');
    if (disable) {
      if (target.id === actorId) throw fail(400, 'You cannot disable your own account');
      if (target.disabledAt) throw fail(409, 'This account is already disabled');
      if (isAdminLevel(target.role)) {
        const others = await tx.user.count({ where: { role: { in: [...ADMIN_LEVEL_ROLES] }, disabledAt: null, id: { not: target.id } } });
        if (others === 0) throw fail(409, 'This is the last active administrator and cannot be disabled');
      }
    } else if (!target.disabledAt) throw fail(409, 'This account is not disabled');
    const updated = await tx.user.update({ where: { id: targetId }, data: { disabledAt: disable ? new Date() : null }, select: { id: true, disabledAt: true } });
    await recordAudit(tx, { actorId, action: disable ? 'user.disable' : 'user.enable', entityType: 'user', entityId: targetId, metadata: disable && reason ? { reason } : {} });
    return updated;
  }
}
const setDisabled = (actorId: string, targetId: string, disable: boolean, reason?: string) => prisma.$transaction((tx) => applyDisabled(tx, actorId, targetId, disable, reason));

const handler = (disable: boolean): RequestHandler => async (req, res, next) => {
  try {
    const parsed = body.safeParse(req.body ?? {});
    if (!parsed.success) return res.status(400).json(bad(`reason must be one of ${DISABLE_REASONS.join(', ')}`));
    if (!disable && parsed.data.reason) return res.status(400).json(bad('A reason is only given when disabling'));
    const id = z.string().uuid().parse(req.params.id);
    const result = await setDisabled((req as AuthRequest).user!.id, id, disable, parsed.data.reason);
    res.json({ success: true, data: { id: result.id, disabledAt: result.disabledAt ? result.disabledAt.toISOString() : null } });
  } catch (error) {
    const status = (error as { status?: number }).status;
    if (status) return res.status(status).json(bad((error as Error).message));
    next(error);
  }
};

router.post('/:id/disable', handler(true));
router.post('/:id/enable', handler(false));

export default router;
