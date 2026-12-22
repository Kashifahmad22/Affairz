import rateLimit, { type RateLimitRequestHandler } from 'express-rate-limit';
import type { Request, Response } from 'express';
import { clientIp } from '../lib/clientIp';

/**
 * Throttling for the credential endpoints only. `GET /auth/me` (a session check made on every page load) is deliberately not limited.
 *
 * Students often share one public IP (hostels, colleges, carrier NAT), so no limit here is a flat per-IP counter on its own:
 *  - login is limited per IP + normalised email (one account cannot be brute-forced, one shared IP cannot lock everyone out),
 *    plus a much looser per-IP ceiling against one machine spraying many accounts. Only failed logins count (`skipSuccessfulRequests`).
 *  - register has its own per-IP budget, separate from login, so signing up never uses up sign-in attempts.
 * Counters live in process memory: with several API instances each keeps its own budget.
 */
export type AuthLimitConfig = { windowMs: number; loginAccountMax: number; loginIpMax: number; registerWindowMs: number; registerIpMax: number };

const intFrom = (value: string | undefined, fallback: number) => { const parsed = Number.parseInt(value ?? '', 10); return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback; };

/** Safe defaults, overridable with AUTH_* environment variables (tests set low values). */
export function authLimitConfigFromEnv(source: NodeJS.ProcessEnv = process.env): AuthLimitConfig {
  return {
    windowMs: intFrom(source.AUTH_LOGIN_WINDOW_MS, 15 * 60 * 1000),
    loginAccountMax: intFrom(source.AUTH_LOGIN_MAX_PER_ACCOUNT, 10),
    loginIpMax: intFrom(source.AUTH_LOGIN_MAX_PER_IP, 200),
    registerWindowMs: intFrom(source.AUTH_REGISTER_WINDOW_MS, 60 * 60 * 1000),
    registerIpMax: intFrom(source.AUTH_REGISTER_MAX_PER_IP, 30),
  };
}

const emailOf = (req: Request) => { const email = (req.body as { email?: unknown } | undefined)?.email; return typeof email === 'string' ? email.trim().toLowerCase().slice(0, 254) : ''; };

const tooMany = (message: string, windowMs: number) => (_req: Request, res: Response) => {
  const retryAfter = Number(res.getHeader('Retry-After')) || Math.ceil(windowMs / 1000);
  res.setHeader('Retry-After', String(retryAfter));
  res.status(429).json({ success: false, error: { message, retryAfterSeconds: retryAfter } });
};

export function createAuthLimiters(config: AuthLimitConfig = authLimitConfigFromEnv()): { loginIp: RateLimitRequestHandler; loginAccount: RateLimitRequestHandler; register: RateLimitRequestHandler } {
  const common = { standardHeaders: true, legacyHeaders: false } as const;
  return {
    loginIp: rateLimit({ ...common, windowMs: config.windowMs, limit: config.loginIpMax, skipSuccessfulRequests: true, keyGenerator: (req) => clientIp(req), handler: tooMany('Too many failed sign-in attempts from this network. Please wait a while and try again.', config.windowMs) }),
    loginAccount: rateLimit({ ...common, windowMs: config.windowMs, limit: config.loginAccountMax, skipSuccessfulRequests: true, keyGenerator: (req) => `${clientIp(req)}|${emailOf(req)}`, handler: tooMany('Too many failed sign-in attempts for this account. Please wait a while and try again.', config.windowMs) }),
    register: rateLimit({ ...common, windowMs: config.registerWindowMs, limit: config.registerIpMax, keyGenerator: (req) => clientIp(req), handler: tooMany('Too many accounts created from this network. Please try again later.', config.registerWindowMs) }),
  };
}
