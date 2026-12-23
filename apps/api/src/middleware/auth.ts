import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { prisma } from '../lib/prisma';
import { isAdminLevel, type Role } from '../modules/auth/permissions';

export type AuthUser = { id: string; role: Role };
export type AuthRequest = Request & { user?: AuthUser };

const unauthorized = (res: Response, message: string) => res.status(401).json({ success: false, error: { message } });

/**
 * Verifies the bearer token, then loads the user so that the role and existence
 * are taken from the database, not from the token. A demoted, disabled or deleted account
 * loses access immediately instead of when its token expires.
 */
export async function requireAuth(req: AuthRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  const token = header?.startsWith('Bearer ') ? header.slice('Bearer '.length) : undefined;
  if (!token) return unauthorized(res, 'Authentication required');
  let payload: { id?: unknown };
  try {
    payload = jwt.verify(token, env.JWT_SECRET) as { id?: unknown };
  } catch {
    return unauthorized(res, 'Invalid or expired token');
  }
  if (typeof payload.id !== 'string') return unauthorized(res, 'Invalid or expired token');
  try {
    const user = await prisma.user.findUnique({ where: { id: payload.id }, select: { id: true, role: true, disabledAt: true } });
    // A deleted or disabled account is treated like an expired token, so the web signs out. This runs on every request, so a token issued before the account was disabled stops working at once.
    if (!user || user.disabledAt) return unauthorized(res, 'Invalid or expired token');
    req.user = { id: user.id, role: user.role };
    next();
  } catch (error) {
    next(error);
  }
}

/** Full access to every admin route: ADMIN and SUPER_ADMIN. The other staff roles are not let in here; routes are opened to them one permission at a time later. */
export function requireAdmin(req: AuthRequest, res: Response, next: NextFunction) {
  if (!isAdminLevel(req.user?.role)) return res.status(403).json({ success: false, error: { message: 'Administrator access required' } });
  next();
}

/** Like requireAuth, but a missing or invalid token just means "not signed in" instead of an error. */
export async function optionalAuth(req: AuthRequest, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  const token = header?.startsWith('Bearer ') ? header.slice('Bearer '.length) : undefined;
  if (!token) return next();
  try {
    const payload = jwt.verify(token, env.JWT_SECRET) as { id?: unknown };
    if (typeof payload.id === 'string') {
      const user = await prisma.user.findUnique({ where: { id: payload.id }, select: { id: true, role: true, disabledAt: true } });
      if (user && !user.disabledAt) req.user = { id: user.id, role: user.role };
    }
  } catch { /* not signed in */ }
  next();
}
