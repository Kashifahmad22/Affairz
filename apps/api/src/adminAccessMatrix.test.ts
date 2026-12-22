import bcrypt from 'bcryptjs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { prisma } from './lib/prisma';
import { app } from './server';
import { adminRoutes } from './test-support/adminRoutes';

// C6: access and leak checks over the whole admin API, not one endpoint at a time.
const suffix = `matrix-${Date.now()}`;
const password = 'access-matrix-123';
const ids: string[] = [];
let adminToken = ''; let studentToken = ''; let studentId = '';
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
const uuid = '00000000-0000-4000-8000-000000000001';
const concrete = (route: string) => { const [method, path] = route.split(' ') as [string, string]; return { method: method.toLowerCase() as 'get' | 'post' | 'put' | 'patch' | 'delete', path: `/api/v1/admin${path.replace(/:[A-Za-z]+/g, uuid)}` }; };

/** Every key name anywhere in a JSON value. */
function keysOf(value: unknown, found = new Set<string>()): Set<string> {
  if (Array.isArray(value)) value.forEach((item) => keysOf(item, found));
  else if (value && typeof value === 'object') for (const [key, inner] of Object.entries(value)) { found.add(key); keysOf(inner, found); }
  return found;
}
const strings = (value: unknown): string[] => (typeof value === 'string' ? [value] : Array.isArray(value) ? value.flatMap(strings) : value && typeof value === 'object' ? Object.values(value).flatMap(strings) : []);

describe('admin API access and leaks (C6)', () => {
  beforeAll(async () => {
    const passwordHash = await bcrypt.hash(password, 4);
    const admin = await prisma.user.create({ data: { email: `adm-${suffix}@example.com`, name: `Matrix Admin ${suffix}`, passwordHash, role: 'ADMIN' } });
    const student = await prisma.user.create({ data: { email: `stu-${suffix}@example.com`, name: `Matrix Student ${suffix}`, passwordHash } });
    ids.push(admin.id, student.id); studentId = student.id;
    adminToken = (await request(app).post('/api/v1/auth/login').send({ email: admin.email, password })).body.data.token;
    studentToken = (await request(app).post('/api/v1/auth/login').send({ email: student.email, password })).body.data.token;
  });
  afterAll(async () => {
    await prisma.auditLog.deleteMany({ where: { OR: [{ actorId: { in: ids } }, { entityId: { in: ids } }] } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
    await prisma.$disconnect();
  });

  it('refuses every admin route, of every method, to a visitor (401) and to a student (403)', async () => {
    const routes = adminRoutes();
    expect(routes.length).toBeGreaterThan(50); // guards against the router walk silently finding nothing
    const wrong: string[] = [];
    for (const route of routes) {
      const { method, path } = concrete(route);
      const visitor = await request(app)[method](path).send({});
      const student = await request(app)[method](path).set(auth(studentToken)).send({});
      if (visitor.status !== 401) wrong.push(`${route} visitor ${visitor.status}`);
      if (student.status !== 403) wrong.push(`${route} student ${student.status}`);
    }
    expect(wrong).toEqual([]);
  });

  it('keeps secrets, answer keys and source text out of the Phase C read endpoints', async () => {
    const paths = ['/insights/overview', '/insights/learning', '/insights/content', '/insights/questions', '/insights/questions?kind=practice&sort=attempts', '/insights/questions/never-attempted', '/users', `/users/${studentId}/summary`, '/audit-log', '/system'];
    const forbidden = ['passwordHash', 'correctOptionId', 'correctLabel', 'sourceText', 'structuredData', 'aiMetadata', 'reviewedById', 'judgeId'];
    for (const path of paths) {
      const response = await request(app).get(`/api/v1/admin${path}`).set(auth(adminToken));
      expect(response.status, path).toBe(200);
      const found = [...keysOf(response.body)].filter((key) => forbidden.includes(key));
      expect(found, path).toEqual([]);
      expect(JSON.stringify(response.body), path).not.toMatch(/\$2[aby]\$|DATABASE_URL|JWT_SECRET|postgres(ql)?:\/\//i);
    }
  });

  it('never shows a full e-mail address in the account list or the audit log, only on the one selected account', async () => {
    const list = await request(app).get(`/api/v1/admin/users?q=${suffix}`).set(auth(adminToken));
    expect(list.body.data.length).toBeGreaterThan(0);
    expect(strings(list.body).some((text) => text.includes(`@example.com`) && !text.includes('***'))).toBe(false);
    await request(app).get(`/api/v1/admin/users/${studentId}/summary`).set(auth(adminToken)); // writes a student.view row
    const log = await request(app).get('/api/v1/admin/audit-log?action=student.view&limit=100').set(auth(adminToken));
    expect(JSON.stringify(log.body)).not.toMatch(/@example\.com/);
    expect(keysOf(log.body).has('email')).toBe(false);
  });
});
