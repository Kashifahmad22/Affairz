import bcrypt from 'bcryptjs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { prisma } from './lib/prisma';
import { app } from './server';

const suffix = `prefs-${Date.now()}`;
let token = ''; let userId = '';
const auth = () => ({ Authorization: `Bearer ${token}` });

describe('language preference (F3)', () => {
  beforeAll(async () => {
    const user = await prisma.user.create({ data: { email: `${suffix}@example.com`, name: 'Prefs Student', passwordHash: await bcrypt.hash('prefs-password-123', 4), role: 'STUDENT' } });
    userId = user.id;
    token = (await request(app).post('/api/v1/auth/login').send({ email: user.email, password: 'prefs-password-123' })).body.data.token;
  });
  afterAll(async () => { await prisma.user.deleteMany({ where: { id: userId } }); });

  it('saves and returns the preferred language', async () => {
    expect((await request(app).get('/api/v1/auth/me').set(auth())).body.data.preferredLanguage).toBe('EN');
    const res = await request(app).patch('/api/v1/auth/me').set(auth()).send({ preferredLanguage: 'HI' });
    expect(res.status).toBe(200);
    expect((await request(app).get('/api/v1/auth/me').set(auth())).body.data.preferredLanguage).toBe('HI');
  });
  it('rejects anonymous calls, unknown languages and any other field (no role escalation)', async () => {
    expect((await request(app).patch('/api/v1/auth/me').send({ preferredLanguage: 'HI' })).status).toBe(401);
    expect((await request(app).patch('/api/v1/auth/me').set(auth()).send({ preferredLanguage: 'FR' })).status).toBe(400);
    expect((await request(app).patch('/api/v1/auth/me').set(auth()).send({ preferredLanguage: 'EN', role: 'ADMIN' })).status).toBe(400);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: userId } })).role).toBe('STUDENT');
  });
});
