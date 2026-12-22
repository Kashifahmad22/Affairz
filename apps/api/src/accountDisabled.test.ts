import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import type { Response } from 'express';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { env } from './config/env';
import { prisma } from './lib/prisma';
import { app } from './server';
import { optionalAuth, requireAuth, type AuthRequest } from './middleware/auth';

// C5.2: a disabled account cannot sign in and its existing tokens stop working on the next request.
const suffix = `dis-${Date.now()}`;
const password = 'disabled-account-123';
const email = (name: string) => `${name}-${suffix}@example.com`;
const ids: Record<string, string> = {};
const tokenFor = (id: string) => jwt.sign({ id }, env.JWT_SECRET, { expiresIn: '1h' });
const bearer = (name: string) => ({ Authorization: `Bearer ${tokenFor(ids[name]!)}` });
let ip = 0;
const login = (address: string, pass = password) => request(app).post('/api/v1/auth/login').set('X-Forwarded-For', `10.88.${Math.floor(++ip / 250)}.${ip % 250}`).send({ email: address, password: pass });
const setDisabled = (name: string, on: boolean) => prisma.user.update({ where: { id: ids[name]! }, data: { disabledAt: on ? new Date() : null } });
async function run(middleware: typeof requireAuth | typeof optionalAuth, name: string) {
  const req = { headers: { authorization: `Bearer ${tokenFor(ids[name]!)}` } } as AuthRequest;
  let status: number | undefined; let body: unknown; let nextCalled = false;
  const res = { status(code: number) { status = code; return this; }, json(value: unknown) { body = value; return this; } } as unknown as Response;
  await middleware(req, res, () => { nextCalled = true; });
  return { req, status, body, nextCalled };
}

describe('disabled accounts (C5.2)', () => {
  beforeAll(async () => {
    const passwordHash = await bcrypt.hash(password, 4);
    for (const [name, role] of [['student', 'STUDENT'], ['admin', 'ADMIN'], ['keeper', 'ADMIN']] as const) ids[name] = (await prisma.user.create({ data: { email: email(name), name, passwordHash, role } })).id;
  });
  afterAll(async () => { await prisma.user.deleteMany({ where: { email: { endsWith: `${suffix}@example.com` } } }); });

  it('refuses sign-in to a disabled account with 403 and a clear message, but only after the right password', async () => {
    await setDisabled('student', true);
    const right = await login(email('student'));
    expect(right.status).toBe(403);
    expect(right.body).toEqual({ success: false, error: { message: 'This account is disabled.' } });
    expect(right.body.data).toBeUndefined();
    // A wrong password gives the ordinary answer, the same as an unknown address, so the message does not reveal which accounts are disabled.
    const wrong = await login(email('student'), 'not-the-password');
    const unknown = await login(email('nobody'));
    expect(wrong.status).toBe(401); expect(unknown.status).toBe(401);
    expect(wrong.body).toEqual(unknown.body);
  });

  it('stops a token issued before the account was disabled, on the very next request', async () => {
    await setDisabled('student', false);
    const token = (await login(email('student'))).body.data.token as string;
    const me = () => request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${token}`);
    expect((await me()).status).toBe(200);
    await setDisabled('student', true);
    const after = await me();
    expect(after.status).toBe(401);
    expect(after.body.error.message).toBe('Invalid or expired token');
    const own = await request(app).get('/api/v1/practice/progress?tzOffset=330').set('Authorization', `Bearer ${token}`);
    expect(own.status).toBe(401);
  });

  it('stops a disabled admin from every admin route (401, not 403)', async () => {
    await setDisabled('admin', true);
    for (const path of ['/api/v1/admin/insights/overview', '/api/v1/admin/users', '/api/v1/admin/audit-log', '/api/v1/admin/system']) {
      expect((await request(app).get(path).set(bearer('admin'))).status, path).toBe(401);
    }
    expect((await request(app).post(`/api/v1/admin/users/${ids.student}/enable`).set(bearer('admin'))).status).toBe(401);
    expect((await request(app).get('/api/v1/admin/users').set(bearer('keeper'))).status).toBe(200); // another admin is unaffected
  });

  it('requireAuth answers 401 and sets no user; optionalAuth carries on as a visitor', async () => {
    const strict = await run(requireAuth, 'student');
    expect(strict).toMatchObject({ status: 401, nextCalled: false, body: { success: false, error: { message: 'Invalid or expired token' } } });
    expect(strict.req.user).toBeUndefined();
    const optional = await run(optionalAuth, 'student');
    expect(optional.nextCalled).toBe(true); expect(optional.req.user).toBeUndefined(); expect(optional.status).toBeUndefined();
  });

  it('lets the account sign in and use the app again as soon as it is re-enabled, with its data intact', async () => {
    await setDisabled('student', false); await setDisabled('admin', false);
    const response = await login(email('student'));
    expect(response.status).toBe(200);
    expect(response.body.data.user).toMatchObject({ id: ids.student, role: 'STUDENT' });
    expect((await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${response.body.data.token}`)).status).toBe(200);
    expect((await request(app).get('/api/v1/admin/users').set(bearer('admin'))).status).toBe(200);
  });

  it('does not let a disabled account be registered again with the same address (409, as for any taken address)', async () => {
    await setDisabled('student', true);
    const response = await request(app).post('/api/v1/auth/register').set('X-Forwarded-For', '10.89.0.1').send({ email: email('student'), password, name: 'Again' });
    expect(response.status).toBe(409);
    await setDisabled('student', false);
  });
});
