import bcrypt from 'bcryptjs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { prisma } from './lib/prisma';
import { app } from './server';
import { istDate } from './modules/admin/insights/window';

const suffix = `ins-${Date.now()}`;
const password = 'insights-password-123';
const api = (path: string) => `/api/v1/admin/insights${path}`;
let adminToken = ''; let studentToken = ''; let adminId = ''; let studentId = ''; let questionId = ''; let paperId = '';
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
const DAY = 86_400_000;
// 40 days ago is far from anything other suites write (they write "now"), so the figures for that one day are exact.
// 19:00 UTC is 00:30 the next day in India, so a day cut in UTC (or in the wrong direction) lands on the wrong date whatever time the suite runs at.
const backdated = new Date(new Date(Date.now() - 40 * DAY).setUTCHours(19, 0, 0, 0));
const backdatedDay = istDate(backdated);
const overview = async (window = 90) => (await request(app).get(api(`/overview?window=${window}`)).set(auth(adminToken))).body.data;

describe('admin insights overview', () => {
  beforeAll(async () => {
    const passwordHash = await bcrypt.hash(password, 4);
    adminId = (await prisma.user.create({ data: { email: `admin-${suffix}@example.com`, name: 'Insights Admin', passwordHash, role: 'ADMIN', createdAt: backdated } })).id;
    studentId = (await prisma.user.create({ data: { email: `student-${suffix}@example.com`, name: 'Insights Student', passwordHash, createdAt: backdated } })).id;
    adminToken = (await request(app).post('/api/v1/auth/login').send({ email: `admin-${suffix}@example.com`, password })).body.data.token;
    studentToken = (await request(app).post('/api/v1/auth/login').send({ email: `student-${suffix}@example.com`, password })).body.data.token;
    const exam = await prisma.examination.findUniqueOrThrow({ where: { code: 'UPPCS' } });
    paperId = (await prisma.pYQPaper.create({ data: { examinationId: exam.id, year: 2094, paperName: `Insights paper ${suffix}` } })).id;
    questionId = (await prisma.pYQQuestion.create({ data: { paperId, questionEn: `Insights question ${suffix}` } })).id;
    await prisma.questionAttempt.createMany({ data: [{ userId: studentId, pyqQuestionId: questionId, createdAt: backdated }, { userId: adminId, pyqQuestionId: questionId, createdAt: backdated }] });
  });
  afterAll(async () => {
    await prisma.pYQQuestion.deleteMany({ where: { paperId } });
    await prisma.pYQPaper.deleteMany({ where: { id: paperId } });
    await prisma.user.deleteMany({ where: { id: { in: [adminId, studentId] } } });
    await prisma.$disconnect();
  });

  it('is closed to visitors (401) and students (403) and open to an admin (200)', async () => {
    expect((await request(app).get(api('/overview'))).status).toBe(401);
    expect((await request(app).get(api('/overview')).set(auth(studentToken))).status).toBe(403);
    expect((await request(app).get(api('/overview')).set(auth(adminToken))).status).toBe(200);
  });

  it('defaults to 30 days, accepts 1 to 90 and refuses anything else with a 400', async () => {
    expect((await overview(30)).answers.daily).toHaveLength(30);
    const base = (await request(app).get(api('/overview')).set(auth(adminToken))).body.data;
    expect(base.windowDays).toBe(30); expect(base.registrations.daily).toHaveLength(30);
    expect((await overview(7)).answers.daily).toHaveLength(7);
    expect((await overview(90)).registrations.daily).toHaveLength(90);
    for (const bad of ['0', '91', '1.5', 'abc', '-1']) expect((await request(app).get(api(`/overview?window=${bad}`)).set(auth(adminToken))).status).toBe(400);
  });

  it('states its time zone and a definition for every figure, and lists what is not collected', async () => {
    const data = await overview();
    expect(data.timeZone).toBe('Asia/Kolkata'); expect(data.weekStartsOn).toBe('Monday');
    for (const key of ['registeredStudents', 'registrations', 'answeringActive', 'answers', 'articles', 'pyqs', 'aiQuestionDrafts', 'reviewQueue', 'lastImport', 'editions', 'bookmarks']) expect(typeof data.definitions[key]).toBe('string');
    expect(data.definitions.answeringActive).toMatch(/not "active users"/);
    expect(data.notCollected.map((item: { key: string }) => item.key)).toEqual(['reads', 'sessions', 'retention', 'errors']);
  });

  it('counts student accounts and student answers on the right IST day, and ignores administrators', async () => {
    const data = await overview();
    const registered = data.registrations.daily.find((d: { date: string }) => d.date === backdatedDay);
    const answered = data.answers.daily.find((d: { date: string }) => d.date === backdatedDay);
    expect(registered.count).toBe(1); // the student; the admin created the same day is not a student
    expect(answered).toMatchObject({ pyq: 1, currentAffairs: 0 }); // the student's answer; the admin's is left out
    expect(data.registrations.totalStudents).toBeGreaterThanOrEqual(1);
  });

  it('counts a student who answered recently as answering-active, and never returns negative or non-numeric figures', async () => {
    await prisma.questionAttempt.create({ data: { userId: studentId, pyqQuestionId: questionId } });
    const after = await overview(7);
    expect(after.answeringActive.last7Days).toBeGreaterThanOrEqual(1);
    expect(after.answeringActive.last30Days).toBeGreaterThanOrEqual(after.answeringActive.last7Days);
    expect(after.answers.inWindow).toBeGreaterThanOrEqual(1);
    for (const value of [after.answeringActive.yesterday, after.answeringActive.last7Days, after.pipeline.articles.total, after.reviewQueue.pendingItems]) expect(Number.isInteger(value) && value >= 0).toBe(true);
  });

  it('returns aggregates only: no emails, names, answer keys, source text, hashes or reviewer ids', async () => {
    const text = JSON.stringify(await overview());
    for (const forbidden of ['correctOptionId', 'correctLabel', 'sourceText', 'structuredData', 'passwordHash', 'reviewedById', 'judgedById', 'aiDrafted', '@example.com', 'Insights Student', 'Insights Admin']) expect(text).not.toContain(forbidden);
  });
});
