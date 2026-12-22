import bcrypt from 'bcryptjs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { prisma } from './lib/prisma';
import { app } from './server';

const suffix = `usr-${Date.now()}`;
const password = 'users-password-123';
const api = (path: string) => `/api/v1/admin/users${path}`;
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
let adminToken = ''; let studentToken = ''; const ids: string[] = []; let adminId = ''; let paperId = ''; let questionId = ''; let articleId = ''; let newsQuestionId = '';
const people: { id: string; email: string; name: string }[] = [];
const t0 = Date.parse('2090-01-01T00:00:00Z'); // far future so these accounts sort first and no other suite's accounts interleave
const get = (path: string, token = adminToken) => request(app).get(api(path)).set(auth(token));

describe('admin users', () => {
  beforeAll(async () => {
    const passwordHash = await bcrypt.hash(password, 4);
    for (let i = 0; i < 7; i++) {
      const email = `Person${i}-${suffix}@example.com`;
      const user = await prisma.user.create({ data: { email, name: `Zed Person ${i} ${suffix}`, passwordHash, createdAt: new Date(t0 - i * 1000) } });
      people.push({ id: user.id, email, name: user.name }); ids.push(user.id);
    }
    adminId = (await prisma.user.create({ data: { email: `adm-${suffix}@example.com`, name: `Zed Admin ${suffix}`, passwordHash, role: 'ADMIN', createdAt: new Date(t0 + 5000) } })).id; ids.push(adminId);
    adminToken = (await request(app).post('/api/v1/auth/login').send({ email: `adm-${suffix}@example.com`, password })).body.data.token;
    studentToken = (await request(app).post('/api/v1/auth/login').send({ email: people[0]!.email, password })).body.data.token;
    const exam = await prisma.examination.findUniqueOrThrow({ where: { code: 'UPPCS' } });
    paperId = (await prisma.pYQPaper.create({ data: { examinationId: exam.id, year: 2093, paperName: `Users paper ${suffix}` } })).id;
    questionId = (await prisma.pYQQuestion.create({ data: { paperId, questionEn: `Users question ${suffix}` } })).id;
    articleId = (await prisma.currentAffair.create({ data: { headlineEn: `Users article ${suffix}`, summaryEn: 's', contentEn: 'c', sourceName: 'Users test', publishedAt: new Date() } })).id;
    newsQuestionId = (await prisma.newsPracticeQuestion.create({ data: { currentAffairId: articleId, format: 'SINGLE_CORRECT', questionEn: 'q', options: [], correctLabel: 'A', explanationEn: 'e' } })).id;
    const first = people[1]!.id;
    await prisma.questionAttempt.createMany({ data: [{ userId: first, pyqQuestionId: questionId, createdAt: new Date('2090-01-02T00:00:00Z') }, { userId: first, pyqQuestionId: questionId, createdAt: new Date('2090-01-03T00:00:00Z') }] });
    await prisma.newsQuestionAttempt.create({ data: { userId: first, newsQuestionId, createdAt: new Date('2090-01-04T00:00:00Z') } });
    await prisma.userBookmark.create({ data: { userId: first, pyqQuestionId: questionId } });
    await prisma.currentAffairBookmark.create({ data: { userId: first, currentAffairId: articleId } });
  });
  afterAll(async () => {
    await prisma.currentAffair.deleteMany({ where: { id: articleId } });
    await prisma.pYQQuestion.deleteMany({ where: { paperId } });
    await prisma.pYQPaper.deleteMany({ where: { id: paperId } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
    await prisma.$disconnect();
  });

  it('is closed to visitors (401) and students (403)', async () => {
    expect((await request(app).get(api(''))).status).toBe(401);
    expect((await get('', studentToken)).status).toBe(403);
    expect((await request(app).get(api(`/${people[1]!.id}/summary`)).set(auth(studentToken))).status).toBe(403);
  });

  it('pages newest first by cursor without repeats or gaps, 3 at a time', async () => {
    const seen: string[] = []; let cursor: string | undefined; let pages = 0;
    const mine = new Set(ids);
    do {
      const res = await get(`?limit=3&q=${suffix}${cursor ? `&cursor=${cursor}` : ''}`);
      expect(res.status).toBe(200);
      expect(res.body.data.length).toBeLessThanOrEqual(3);
      seen.push(...res.body.data.map((u: { id: string }) => u.id));
      cursor = res.body.meta.nextCursor ?? undefined; pages++;
    } while (cursor && pages < 10);
    expect(seen.filter((id) => mine.has(id))).toEqual([adminId, ...people.map((p) => p.id)]); // newest first; the admin is the newest
    expect(new Set(seen).size).toBe(seen.length);
    expect(pages).toBe(3);
  });

  it('masks e-mail in the list and shows it in full when searching', async () => {
    const listed = (await get('?limit=100')).body.data as { email: string; emailMasked: boolean }[];
    expect(listed.length).toBeGreaterThan(0);
    for (const user of listed) { expect(user.emailMasked).toBe(true); expect(user.email).toMatch(/^.\*\*\*@/); }
    const found = (await get(`?q=${encodeURIComponent(people[2]!.email.toLowerCase())}`)).body.data;
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ email: people[2]!.email, emailMasked: false });
  });

  it('filters by role and reports the matching total', async () => {
    const res = await get(`?role=ADMIN&q=${suffix}`);
    expect(res.body.data.map((u: { id: string }) => u.id)).toEqual([adminId]);
    expect(res.body.meta.total).toBe(1);
    const students = await get(`?role=STUDENT&q=${suffix}`);
    expect(students.body.meta.total).toBe(7);
    expect(students.body.data.every((u: { role: string }) => u.role === 'STUDENT')).toBe(true);
  });

  it('counts answers in both tables, bookmarks and the last answer', async () => {
    const row = (await get(`?q=${encodeURIComponent(people[1]!.email)}`)).body.data[0];
    expect(row.answers).toEqual({ pyq: 2, currentAffairs: 1 });
    expect(row.bookmarks).toEqual({ pyq: 1, articles: 1 });
    expect(row.lastAnsweredAt).toBe('2090-01-04T00:00:00.000Z');
    const quiet = (await get(`?q=${encodeURIComponent(people[3]!.email)}`)).body.data[0];
    expect(quiet).toMatchObject({ answers: { pyq: 0, currentAffairs: 0 }, lastAnsweredAt: null });
  });

  it('refuses bad limit, role and cursor with 400', async () => {
    for (const bad of ['?limit=0', '?limit=101', '?limit=abc', '?role=EDITOR', '?cursor=garbage']) expect((await get(bad)).status, bad).toBe(400);
  });

  it('returns no password hash, token or other private field', async () => {
    const text = JSON.stringify((await get(`?q=${suffix}`)).body);
    for (const forbidden of ['passwordHash', 'bcrypt', '$2a$', '$2b$', 'preferredLanguage', 'sourceText', 'correctOptionId']) expect(text).not.toContain(forbidden);
  });

  it('gives a one-account summary with the student-view figures, counts only', async () => {
    const res = await request(app).get(api(`/${people[1]!.id}/summary`)).set(auth(adminToken));
    expect(res.status).toBe(200);
    const d = res.body.data;
    expect(d.user).toMatchObject({ id: people[1]!.id, email: people[1]!.email, role: 'STUDENT' });
    expect(d.answers).toEqual({ pyq: 2, currentAffairs: 1 });
    expect(d.progress.repeats).toBe(1); // the second try of the same question does not count
    expect(d.progress.totals.attempted).toBe(2); // one PYQ question + one current-affairs question
    expect(d.progress).not.toHaveProperty('recent'); expect(d.progress).not.toHaveProperty('days');
    expect(d.truncated).toBe(false); expect(d.timeZone).toBe('Asia/Kolkata');
    const text = JSON.stringify(d);
    for (const forbidden of ['passwordHash', 'questionEn', 'correctOptionId', 'correctLabel', 'selectedOptionId']) expect(text).not.toContain(forbidden);
  });

  it('answers 404 for an unknown account and 400 for a malformed id', async () => {
    expect((await request(app).get(api('/00000000-0000-4000-8000-000000000000/summary')).set(auth(adminToken))).status).toBe(404);
    expect((await request(app).get(api('/not-a-uuid/summary')).set(auth(adminToken))).status).toBe(400);
  });
});
