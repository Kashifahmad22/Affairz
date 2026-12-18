import { vi } from 'vitest';
// Low limits so the suite can exercise the throttles quickly. Must be set before the server module loads.
vi.hoisted(() => {
  process.env.AUTH_LOGIN_MAX_PER_ACCOUNT = '3'; process.env.AUTH_LOGIN_MAX_PER_IP = '8'; process.env.AUTH_REGISTER_MAX_PER_IP = '2';
  process.env.AUTH_LOGIN_WINDOW_MS = '60000'; process.env.AUTH_REGISTER_WINDOW_MS = '60000';
});
import bcrypt from 'bcryptjs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { prisma } from './lib/prisma';
import { app } from './server';
import { authLimitConfigFromEnv } from './middleware/authLimits';

const suffix = `limits-${Date.now()}`;
const password = 'limits-password-123';
const email = (name: string) => `${name}-${suffix}@example.com`;
const created: string[] = [];
const login = (address: string, pass = password, ip = '10.0.0.1') => request(app).post('/api/v1/auth/login').set('X-Forwarded-For', ip).send({ email: address, password: pass });

describe('auth rate limits (F6)', () => {
  beforeAll(async () => {
    const passwordHash = await bcrypt.hash(password, 4);
    for (const name of ['alice', 'bob', 'carol']) created.push((await prisma.user.create({ data: { email: email(name), name, passwordHash } })).id);
  });
  afterAll(async () => { await prisma.user.deleteMany({ where: { OR: [{ id: { in: created } }, { email: { endsWith: `${suffix}@example.com` } }] } }); });

  it('reads configurable limits from the environment with safe defaults', () => {
    expect(authLimitConfigFromEnv({})).toEqual({ windowMs: 900000, loginAccountMax: 10, loginIpMax: 200, registerWindowMs: 3600000, registerIpMax: 30 });
    expect(authLimitConfigFromEnv({ AUTH_LOGIN_MAX_PER_ACCOUNT: 'junk', AUTH_REGISTER_MAX_PER_IP: '5' })).toMatchObject({ loginAccountMax: 10, registerIpMax: 5 });
  });

  it('never throttles GET /auth/me', async () => {
    const token = (await login(email('carol'), password, '10.0.9.9')).body.data.token;
    for (let i = 0; i < 25; i++) expect((await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${token}`)).status).toBe(200);
  });

  it('locks one account after repeated failures, with 429, a clear message and Retry-After', async () => {
    for (let i = 0; i < 3; i++) expect((await login(email('alice'), 'wrong-password-1', '10.0.1.1')).status).toBe(401);
    const blocked = await login(email('alice'), 'wrong-password-1', '10.0.1.1');
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.message).toMatch(/Too many failed sign-in attempts/);
    expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0);
    // The email is normalised, so case and spacing tricks do not give a fresh budget.
    expect((await login(` ${email('alice').toUpperCase()}`, 'wrong-password-1', '10.0.1.1')).status).toBe(429);
  });

  it('does not let one shared IP lock out a different account, and successful logins do not use the budget', async () => {
    expect((await login(email('bob'), password, '10.0.1.1')).status).toBe(200); // same IP as the locked alice
    for (let i = 0; i < 6; i++) expect((await login(email('bob'), password, '10.0.2.2')).status).toBe(200);
    // The locked account can still sign in from another network address.
    expect((await login(email('alice'), password, '10.0.3.3')).status).toBe(200);
  });

  it('applies a looser per-IP ceiling against one address spraying many accounts', async () => {
    let status = 0;
    for (let i = 0; i < 12 && status !== 429; i++) status = (await login(`nobody${i}-${suffix}@example.com`, 'wrong-password-1', '10.0.4.4')).status;
    expect(status).toBe(429);
  });

  it('limits registration separately from login', async () => {
    const register = (name: string) => request(app).post('/api/v1/auth/register').set('X-Forwarded-For', '10.0.5.5').send({ email: email(name), password, name });
    expect((await register('reg-one')).status).toBe(201);
    expect((await register('reg-two')).status).toBe(201);
    const blocked = await register('reg-three');
    expect(blocked.status).toBe(429); expect(blocked.headers['retry-after']).toBeDefined();
    expect((await login(email('bob'), password, '10.0.5.5')).status).toBe(200); // sign-in unaffected by the register budget
  });
});
