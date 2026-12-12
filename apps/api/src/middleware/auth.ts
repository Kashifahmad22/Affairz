import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
export type AuthUser = { id: string; role: 'STUDENT' | 'ADMIN' };
export type AuthRequest = Request & { user?: AuthUser };
export function requireAuth(req: AuthRequest, res: Response, next: NextFunction) { const token = req.headers.authorization?.replace('Bearer ', ''); if (!token) return res.status(401).json({ success: false, error: { message: 'Authentication required' } }); try { req.user = jwt.verify(token, env.JWT_SECRET) as AuthUser; next(); } catch { return res.status(401).json({ success: false, error: { message: 'Invalid or expired token' } }); } }
export function requireAdmin(req: AuthRequest, res: Response, next: NextFunction) { if (req.user?.role !== 'ADMIN') return res.status(403).json({ success: false, error: { message: 'Administrator access required' } }); next(); }
