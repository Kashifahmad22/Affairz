import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { prisma } from '../../lib/prisma';
import { env } from '../../config/env';
import { requireAuth, type AuthRequest } from '../../middleware/auth';
import { createAuthLimiters } from '../../middleware/authLimits';
const router = Router();
const limits = createAuthLimiters();
const credentials = z.object({ email: z.string().trim().toLowerCase().email().max(254), password: z.string().min(8).max(200), name: z.string().trim().min(2).max(80).optional() });
const tokenFor = (user: { id: string; role: 'STUDENT' | 'ADMIN' }) => jwt.sign({ id: user.id, role: user.role }, env.JWT_SECRET, { expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'] });
/** Anyone can create a student account. The role is never read from the request: new accounts are always students. */
router.post('/register', limits.register, async (req, res, next) => {
  try {
    const input = credentials.parse(req.body);
    const taken = await prisma.user.findFirst({ where: { email: { equals: input.email, mode: 'insensitive' } }, select: { id: true } });
    if (taken) return res.status(409).json({ success: false, error: { message: 'An account with this email already exists. Sign in instead.' } });
    const passwordHash = await bcrypt.hash(input.password, 12);
    const user = await prisma.user.create({ data: { email: input.email, name: input.name ?? input.email.split('@')[0]!, passwordHash, role: 'STUDENT' } });
    res.status(201).json({ success: true, data: { token: tokenFor(user), user: { id: user.id, email: user.email, name: user.name, role: user.role } } });
  } catch (error) {
    if (typeof error === 'object' && error && 'code' in error && (error as { code: string }).code === 'P2002') return res.status(409).json({ success: false, error: { message: 'An account with this email already exists. Sign in instead.' } });
    next(error);
  }
});
router.post('/login', limits.loginIp, limits.loginAccount, async (req, res, next) => { try { const input = credentials.pick({ email: true, password: true }).parse(req.body); const user = await prisma.user.findFirst({ where: { email: { equals: input.email, mode: 'insensitive' } } }); if (!user || !(await bcrypt.compare(input.password, user.passwordHash))) return res.status(401).json({ success: false, error: { message: 'Invalid email or password' } }); res.json({ success: true, data: { token: tokenFor(user), user: { id: user.id, email: user.email, name: user.name, role: user.role } } }); } catch (e) { next(e); } });
router.get('/me', requireAuth, async (req: AuthRequest, res, next) => { try { const user = await prisma.user.findUnique({ where: { id: req.user!.id }, select: { id: true, email: true, name: true, role: true, preferredLanguage: true } }); res.json({ success: true, data: user }); } catch (e) { next(e); } });
/** A student may change only their own display language here. Nothing else on the account can be edited through this route. */
router.patch('/me', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const input = z.object({ preferredLanguage: z.enum(['EN', 'HI']) }).strict().parse(req.body);
    const user = await prisma.user.update({ where: { id: req.user!.id }, data: { preferredLanguage: input.preferredLanguage }, select: { id: true, email: true, name: true, role: true, preferredLanguage: true } });
    res.json({ success: true, data: user });
  } catch (error) { next(error); }
});
export default router;
