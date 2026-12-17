import { afterAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { prisma } from './lib/prisma';
import { app } from './server';

const suffix = Date.now();
const email = `new.student.${suffix}@example.test`;

describe('account creation', () => {
  afterAll(async () => { await prisma.user.deleteMany({ where: { email: { contains: `${suffix}@example.test` } } }); await prisma.$disconnect(); });

  it('creates a student account that can use the app straight away, and never grants a role from the request', async () => {
    const response = await request(app).post('/api/v1/auth/register').send({ name: '  Asha Verma ', email: `  ${email.toUpperCase()} `, password: 'a-long-password', role: 'ADMIN' });
    expect(response.status).toBe(201);
    expect(response.body.data.user).toMatchObject({ email, name: 'Asha Verma', role: 'STUDENT' });
    expect(JSON.stringify(response.body)).not.toContain('passwordHash');
    const token = response.body.data.token as string;
    expect((await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${token}`)).body.data.email).toBe(email);
    expect((await request(app).get('/api/v1/practice/progress').set('Authorization', `Bearer ${token}`)).status).toBe(200);
    expect((await request(app).get('/api/v1/admin/imports').set('Authorization', `Bearer ${token}`)).status).toBe(403);
  });

  it('signs in with the email in any letter case, and refuses a wrong password', async () => {
    const ok = await request(app).post('/api/v1/auth/login').send({ email: email.toUpperCase(), password: 'a-long-password' });
    expect(ok.status).toBe(200);
    expect(ok.body.data.user.role).toBe('STUDENT');
    expect((await request(app).post('/api/v1/auth/login').send({ email, password: 'wrong-password' })).status).toBe(401);
  });

  it('refuses a second account for the same email in any letter case, with a clear message', async () => {
    const again = await request(app).post('/api/v1/auth/register').send({ name: 'Someone Else', email: email.toUpperCase(), password: 'another-password' });
    expect(again.status).toBe(409);
    expect(again.body.error.message).toMatch(/already exists/i);
  });

  it('rejects a short password and a malformed email', async () => {
    expect((await request(app).post('/api/v1/auth/register').send({ name: 'Short Pass', email: `short.${suffix}@example.test`, password: 'short' })).status).toBe(400);
    expect((await request(app).post('/api/v1/auth/register').send({ name: 'Bad Email', email: 'not-an-email', password: 'a-long-password' })).status).toBe(400);
  });
});
