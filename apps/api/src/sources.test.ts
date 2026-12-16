import bcrypt from 'bcryptjs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { prisma } from './lib/prisma';
import { app } from './server';

const suffix = `sources-${Date.now()}`;
const password = 'sources-password-123';
let adminId = '';
let studentId = '';
let adminToken = '';
let studentToken = '';
const newsIds: string[] = [];
const asAdmin = () => ({ Authorization: `Bearer ${adminToken}` });
const asStudent = () => ({ Authorization: `Bearer ${studentToken}` });
const name = (label: string) => `Synthetic Source ${label} ${suffix}`;

describe('sources admin API', () => {
  beforeAll(async () => {
    const passwordHash = await bcrypt.hash(password, 4);
    adminId = (await prisma.user.create({ data: { email: `admin-${suffix}@example.com`, name: 'Sources Admin', passwordHash, role: 'ADMIN' } })).id;
    studentId = (await prisma.user.create({ data: { email: `student-${suffix}@example.com`, name: 'Sources Student', passwordHash } })).id;
    adminToken = (await request(app).post('/api/v1/auth/login').send({ email: `admin-${suffix}@example.com`, password })).body.data.token;
    studentToken = (await request(app).post('/api/v1/auth/login').send({ email: `student-${suffix}@example.com`, password })).body.data.token;
  });

  afterAll(async () => {
    await prisma.currentAffair.deleteMany({ where: { id: { in: newsIds } } });
    await prisma.source.deleteMany({ where: { name: { endsWith: suffix } } });
    await prisma.user.deleteMany({ where: { id: { in: [adminId, studentId] } } });
    await prisma.$disconnect();
  });

  it('creates, lists and renames a source', async () => {
    const created = await request(app).post('/api/v1/admin/sources').set(asAdmin()).send({ name: name('A'), kind: 'NEWSPAPER_EDITORIAL', homepageUrl: 'https://example.com' });
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({ kind: 'NEWSPAPER_EDITORIAL', language: 'EN', displayPolicy: 'SUMMARY_WITH_LINK', active: true });
    const renamed = await request(app).patch(`/api/v1/admin/sources/${created.body.data.id}`).set(asAdmin()).send({ name: name('B') });
    expect(renamed.status).toBe(200);
    expect(renamed.body.data.name).toBe(name('B'));
    const list = await request(app).get('/api/v1/admin/sources').set(asAdmin());
    expect(list.status).toBe(200);
    const names = (list.body.data as { name: string }[]).map((s) => s.name);
    expect(names).toContain(name('B'));
    expect(names).not.toContain(name('A'));
  });

  it('rejects a duplicate source name with 409', async () => {
    const body = { name: name('Dup'), kind: 'GOVERNMENT' };
    expect((await request(app).post('/api/v1/admin/sources').set(asAdmin()).send(body)).status).toBe(201);
    expect((await request(app).post('/api/v1/admin/sources').set(asAdmin()).send(body)).status).toBe(409);
  });

  it('students cannot manage sources (403)', async () => {
    expect((await request(app).get('/api/v1/admin/sources').set(asStudent())).status).toBe(403);
    expect((await request(app).post('/api/v1/admin/sources').set(asStudent()).send({ name: name('S'), kind: 'OTHER' })).status).toBe(403);
  });

  it('admin news create with sourceId fills sourceName', async () => {
    const source = await request(app).post('/api/v1/admin/sources').set(asAdmin()).send({ name: name('News'), kind: 'NEWS_REPORT' });
    const sourceId = source.body.data.id as string;
    const created = await request(app).post('/api/v1/admin/news').set(asAdmin()).send({ headlineEn: `Synthetic headline ${suffix}`, summaryEn: 'Synthetic summary', contentEn: 'Synthetic content', publishedAt: new Date().toISOString(), sourceId, originalUrl: 'https://example.com/a', contentKind: 'EDITORIAL' });
    expect(created.status).toBe(201);
    newsIds.push(created.body.data.id);
    expect(created.body.data).toMatchObject({ sourceName: name('News'), sourceId, originalUrl: 'https://example.com/a', contentKind: 'EDITORIAL' });
  });

  it('rejects non-http(s) URLs on sources and articles', async () => {
    const bad = 'javascript:alert(1)';
    expect((await request(app).post('/api/v1/admin/sources').set(asAdmin()).send({ name: name('BadUrl'), kind: 'OTHER', homepageUrl: bad })).status).toBe(400);
    const article = { headlineEn: `Synthetic bad url ${suffix}`, summaryEn: 's', contentEn: 'c', sourceName: name('BadUrl'), publishedAt: '2090-01-01T00:00:00Z' };
    expect((await request(app).post('/api/v1/admin/news').set(asAdmin()).send({ ...article, sourceUrl: bad })).status).toBe(400);
    expect((await request(app).post('/api/v1/admin/news').set(asAdmin()).send({ ...article, originalUrl: bad })).status).toBe(400);
  });
});
