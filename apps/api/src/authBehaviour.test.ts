import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import type { Response } from 'express';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { env } from './config/env';
import { prisma } from './lib/prisma';
import { app } from './server';
import { optionalAuth, requireAuth, type AuthRequest } from './middleware/auth';

// C5.0: pins how sign-in and the auth middleware behave today, before accounts can be disabled (C5.1+).
// Any change to these answers from C5.1 on must be deliberate and visible in this file.
const suffix = `auth-base-${Date.now()}`;
const password = 'baseline-password-123';
const email = (name: string) => `${name}-${suffix}@example.com`;
const ids: Record<string, string> = {};
const tokenFor = (id: string, expiresIn = '1h') => jwt.sign({ id }, env.JWT_SECRET, { expiresIn } as jwt.SignOptions);
const bearer = (id: string) => ({ Authorization: `Bearer ${tokenFor(id)}` });
let ip = 0;
const login = (address: string, pass = password) => request(app).post('/api/v1/auth/login').set('X-Forwarded-For', `10.77.${Math.floor(++ip / 250)}.${ip % 250}`).send({ email: address, password: pass });

/** Runs a middleware against a fake request and reports what it did. */
async function run(middleware: typeof requireAuth | typeof optionalAuth, authorization?: string) {
  const req = { headers: authorization ? { authorization } : {} } as AuthRequest;
  let status: number | undefined; let body: unknown; let nextCalled = false; let nextError: unknown;
  const res = { status(code: number) { status = code; return this; }, json(value: unknown) { body = value; return this; } } as unknown as Response;
  await middleware(req, res, (error?: unknown) => { nextCalled = true; nextError = error; });
  return { req, status, body, nextCalled, nextError };
}

describe('auth behaviour baseline (C5.0)', () => {
  beforeAll(async () => {
    const passwordHash = await bcrypt.hash(password, 4);
    for (const [name, role] of [['student', 'STUDENT'], ['admin', 'ADMIN']] as const) ids[name] = (await prisma.user.create({ data: { email: email(name), name, passwordHash, role } })).id;
  });
  afterAll(async () => { await prisma.user.deleteMany({ where: { email: { endsWith: `${suffix}@example.com` } } }); });

  describe('sign in', () => {
    it('returns a token and the account (id, email, name, role) for the right password, matching the e-mail in any letter case', async () => {
      const response = await login(email('student').toUpperCase());
      expect(response.status).toBe(200);
      expect(response.body.data.user).toEqual({ id: ids.student, email: email('student'), name: 'student', role: 'STUDENT' });
      expect(jwt.verify(response.body.data.token, env.JWT_SECRET)).toMatchObject({ id: ids.student, role: 'STUDENT' });
    });
    it('answers a wrong password and an unknown e-mail with the same 401 and message', async () => {
      const wrong = await login(email('student'), 'not-the-password');
      const unknown = await login(email('nobody'));
      expect(wrong.status).toBe(401); expect(unknown.status).toBe(401);
      expect(wrong.body).toEqual(unknown.body);
      expect(wrong.body.error.message).toBe('Invalid email or password');
    });
    it('never puts the password hash in the answer', async () => {
      expect(JSON.stringify((await login(email('admin'))).body)).not.toMatch(/passwordHash|\$2[aby]\$/);
    });
  });

  describe('GET /auth/me', () => {
    it('gives the signed-in account and refuses a missing, malformed or expired token with 401', async () => {
      const ok = await request(app).get('/api/v1/auth/me').set(bearer(ids.student!));
      expect(ok.status).toBe(200);
      expect(ok.body.data).toMatchObject({ id: ids.student, email: email('student'), role: 'STUDENT' });
      expect(ok.body.data).not.toHaveProperty('passwordHash');
      expect((await request(app).get('/api/v1/auth/me')).status).toBe(401);
      expect((await request(app).get('/api/v1/auth/me').set('Authorization', 'Bearer not-a-token')).status).toBe(401);
      expect((await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${tokenFor(ids.student!, '-10s')}`)).status).toBe(401);
    });
  });

  describe('requireAuth', () => {
    it('lets a valid token through and sets req.user from the database (id and role only)', async () => {
      const result = await run(requireAuth, `Bearer ${tokenFor(ids.admin!)}`);
      expect(result.nextCalled).toBe(true);
      expect(result.req.user).toEqual({ id: ids.admin, role: 'ADMIN' });
    });
    it('takes the role from the database, not the token', async () => {
      const forged = jwt.sign({ id: ids.student, role: 'ADMIN' }, env.JWT_SECRET);
      expect((await run(requireAuth, `Bearer ${forged}`)).req.user).toEqual({ id: ids.student, role: 'STUDENT' });
    });
    it('answers 401 with a fixed message for no header, a token signed with another secret, a token with no id, and a deleted account', async () => {
      const cases: [string | undefined, string][] = [
        [undefined, 'Authentication required'],
        [`Bearer ${jwt.sign({ id: ids.student }, 'another-secret')}`, 'Invalid or expired token'],
        [`Bearer ${jwt.sign({ nothing: 1 }, env.JWT_SECRET)}`, 'Invalid or expired token'],
        [`Bearer ${tokenFor('00000000-0000-4000-8000-000000000000')}`, 'Invalid or expired token'],
      ];
      for (const [header, message] of cases) {
        const result = await run(requireAuth, header);
        expect(result.status).toBe(401); expect(result.nextCalled).toBe(false);
        expect(result.body).toEqual({ success: false, error: { message } });
      }
    });
  });

  describe('optionalAuth', () => {
    it('sets req.user for a valid token and carries on as a visitor for a missing, bad or unknown-account token', async () => {
      expect((await run(optionalAuth, `Bearer ${tokenFor(ids.student!)}`)).req.user).toEqual({ id: ids.student, role: 'STUDENT' });
      for (const header of [undefined, 'Bearer junk', `Bearer ${tokenFor('00000000-0000-4000-8000-000000000000')}`]) {
        const result = await run(optionalAuth, header);
        expect(result.nextCalled).toBe(true); expect(result.req.user).toBeUndefined(); expect(result.status).toBeUndefined();
      }
    });
  });

  describe('admin gate', () => {
    it('answers 401 to a visitor, 403 to a student and 200 to an admin on admin routes, and the same for the audit log and system status', async () => {
      for (const path of ['/api/v1/admin/insights/overview', '/api/v1/admin/users', '/api/v1/admin/audit-log', '/api/v1/admin/system']) {
        expect((await request(app).get(path)).status, `${path} visitor`).toBe(401);
        const student = await request(app).get(path).set(bearer(ids.student!));
        expect(student.status, `${path} student`).toBe(403);
        expect(student.body.error.message).toBe('Administrator access required');
        expect((await request(app).get(path).set(bearer(ids.admin!))).status, `${path} admin`).toBe(200);
      }
    });
  });

  describe('registration', () => {
    it('always creates a STUDENT, even when the request asks for ADMIN', async () => {
      const address = email('registered');
      const response = await request(app).post('/api/v1/auth/register').set('X-Forwarded-For', '10.78.0.1').send({ email: address, password, name: 'Registered', role: 'ADMIN' });
      expect(response.status).toBe(201);
      expect(response.body.data.user.role).toBe('STUDENT');
    });
  });
});
