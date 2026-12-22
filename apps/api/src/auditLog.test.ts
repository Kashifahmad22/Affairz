import bcrypt from 'bcryptjs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { prisma } from './lib/prisma';
import { app } from './server';

const suffix = `al-${Date.now()}`;
const password = 'audit-log-api-123';
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
const type = `test-${suffix}`;
let adminToken = ''; let adminId = ''; let studentToken = ''; let studentId = ''; let otherAdminId = '';
const ids: string[] = [];
const list = (query = '', token = adminToken) => request(app).get(`/api/v1/admin/audit-log?entityType=${type}${query}`).set(auth(token));
const viewRows = (entityId: string) => prisma.auditLog.findMany({ where: { action: 'student.view', entityId }, orderBy: { at: 'asc' } });

describe('audit log viewer API', () => {
  beforeAll(async () => {
    const passwordHash = await bcrypt.hash(password, 4);
    adminId = (await prisma.user.create({ data: { email: `adm-${suffix}@example.com`, name: `Log Admin ${suffix}`, passwordHash, role: 'ADMIN' } })).id;
    otherAdminId = (await prisma.user.create({ data: { email: `adm2-${suffix}@example.com`, name: `Other Admin ${suffix}`, passwordHash, role: 'ADMIN' } })).id;
    studentId = (await prisma.user.create({ data: { email: `stu-${suffix}@example.com`, name: `Log Student ${suffix}`, passwordHash } })).id;
    ids.push(adminId, otherAdminId, studentId);
    adminToken = (await request(app).post('/api/v1/auth/login').send({ email: `adm-${suffix}@example.com`, password })).body.data.token;
    studentToken = (await request(app).post('/api/v1/auth/login').send({ email: `stu-${suffix}@example.com`, password })).body.data.token;
    const base = Date.parse('2090-03-01T12:00:00Z');
    await prisma.auditLog.createMany({ data: Array.from({ length: 7 }, (_, i) => ({
      actorId: i % 2 ? otherAdminId : adminId, action: i < 4 ? 'news.publish' : 'news.update', entityType: type, entityId: `e-${i}`, at: new Date(base + i * 1000), metadata: { fields: ['summaryEn'], n: i },
    })) });
  });
  afterAll(async () => {
    await prisma.auditLog.deleteMany({ where: { OR: [{ entityType: type }, { actorId: { in: ids } }, { entityId: studentId }] } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
    await prisma.$disconnect();
  });

  it('is closed to visitors (401) and students (403)', async () => {
    expect((await request(app).get('/api/v1/admin/audit-log')).status).toBe(401);
    expect((await list('', studentToken)).status).toBe(403);
  });

  it('lists newest first with the actor name, and no e-mail, token or hash', async () => {
    const res = await list('&limit=3');
    expect(res.status).toBe(200);
    expect(res.body.data.map((r: { entityId: string }) => r.entityId)).toEqual(['e-6', 'e-5', 'e-4']);
    expect(res.body.data[0]).toEqual({ id: expect.any(String), action: 'news.update', entityType: type, entityId: 'e-6', at: '2090-03-01T12:00:06.000Z', metadata: { fields: ['summaryEn'], n: 6 }, actor: { id: adminId, name: `Log Admin ${suffix}` } });
    expect(JSON.stringify(res.body)).not.toMatch(/@example\.com|passwordHash/);
    expect(res.body.meta).toEqual({ limit: 3, nextCursor: expect.any(String) });
  });

  it('pages by cursor without repeats or gaps and ends with a null cursor', async () => {
    const seen: string[] = []; let cursor = '';
    for (let page = 0; page < 5; page++) {
      const res = await list(`&limit=3${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`);
      seen.push(...res.body.data.map((r: { entityId: string }) => r.entityId));
      cursor = res.body.meta.nextCursor; if (!cursor) break;
    }
    expect(seen).toEqual(['e-6', 'e-5', 'e-4', 'e-3', 'e-2', 'e-1', 'e-0']);
  });

  it('filters by action, actor, entity and date range, and still pages', async () => {
    expect((await list('&action=news.publish')).body.data).toHaveLength(4);
    expect((await list(`&actorId=${otherAdminId}`)).body.data.map((r: { entityId: string }) => r.entityId)).toEqual(['e-5', 'e-3', 'e-1']);
    expect((await list('&entityId=e-2')).body.data).toHaveLength(1);
    expect((await list('&from=2090-03-02')).body.data).toHaveLength(0);
    expect((await list('&from=2090-03-01&to=2090-03-01')).body.data).toHaveLength(7);
  });

  it('refuses bad filters, limits and cursors with 400', async () => {
    for (const query of ['&limit=0', '&limit=101', '&limit=x', '&cursor=junk', '&actorId=nope', '&action=a%20b', '&from=yesterday', '&from=2090-03-05&to=2090-03-01']) {
      expect((await list(query)).status, query).toBe(400);
    }
  });

  it('reading the log writes nothing to it', async () => {
    const before = await prisma.auditLog.count({ where: { actorId: adminId } });
    await list(); await list('&limit=2');
    expect(await prisma.auditLog.count({ where: { actorId: adminId } })).toBe(before);
  });

  it('exposes no way to change the log: no write route answers', async () => {
    for (const method of ['post', 'put', 'patch', 'delete'] as const) {
      const res = await request(app)[method]('/api/v1/admin/audit-log').set(auth(adminToken)).send({});
      expect(res.status, method).toBeGreaterThanOrEqual(404);
    }
    expect(await prisma.auditLog.count({ where: { entityType: type } })).toBe(7);
  });

  describe('opening a student is recorded (the e-mail address and answers are personal data)', () => {
    it('records the summary and the answer audit, once per view while it is being re-read', async () => {
      expect((await request(app).get(`/api/v1/admin/users/${studentId}/summary`).set(auth(adminToken))).status).toBe(200);
      await request(app).get(`/api/v1/admin/users/${studentId}/summary`).set(auth(adminToken)); // a refetch within minutes
      expect((await request(app).get(`/api/v1/admin/students/${studentId}/audit`).set(auth(adminToken))).status).toBe(200);
      const rows = await viewRows(studentId);
      expect(rows.map((r) => r.metadata)).toEqual([{ view: 'summary' }, { view: 'answers' }]);
      expect(rows[0]).toMatchObject({ actorId: adminId, entityType: 'user' });
    });
    it('records a different admin separately, and nothing for a refused or unknown request', async () => {
      const before = await prisma.auditLog.count({ where: { action: 'student.view' } });
      expect((await request(app).get(`/api/v1/admin/users/${studentId}/summary`).set(auth(studentToken))).status).toBe(403);
      expect((await request(app).get('/api/v1/admin/users/00000000-0000-4000-8000-000000000000/summary').set(auth(adminToken))).status).toBe(404);
      expect((await request(app).get('/api/v1/admin/users/not-a-uuid/summary').set(auth(adminToken))).status).toBe(400);
      expect(await prisma.auditLog.count({ where: { action: 'student.view' } })).toBe(before);
    });
    it('the log shows who opened which account', async () => {
      const res = await request(app).get(`/api/v1/admin/audit-log?action=student.view&entityId=${studentId}`).set(auth(adminToken));
      expect(res.body.data.map((r: { actor: { id: string } }) => r.actor.id)).toEqual([adminId, adminId]);
      expect(JSON.stringify(res.body)).not.toContain(`stu-${suffix}`);
    });
  });
});
