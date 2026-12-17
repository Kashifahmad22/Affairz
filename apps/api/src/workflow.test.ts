import bcrypt from 'bcryptjs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { prisma } from './lib/prisma';
import { app } from './server';

const suffix = `workflow-${Date.now()}`;
let adminToken = '';
let studentToken = '';
let adminId = '';
let studentId = '';
let examinationId = '';
let newsId = '';
let questionId = '';

describe('admin-to-student learning workflow', () => {
  beforeAll(async () => {
    const examination = await prisma.examination.findUniqueOrThrow({ where: { code: 'UPPCS' } });
    examinationId = examination.id;
    const passwordHash = await bcrypt.hash('workflow-password-123', 4);
    const admin = await prisma.user.create({ data: { email: `admin-${suffix}@example.com`, name: 'Workflow Admin', passwordHash, role: 'ADMIN' } });
    const student = await prisma.user.create({ data: { email: `student-${suffix}@example.com`, name: 'Workflow Student', passwordHash, role: 'STUDENT' } });
    adminId = admin.id; studentId = student.id;
    adminToken = (await request(app).post('/api/v1/auth/login').send({ email: admin.email, password: 'workflow-password-123' })).body.data.token;
    studentToken = (await request(app).post('/api/v1/auth/login').send({ email: student.email, password: 'workflow-password-123' })).body.data.token;
  });

  afterAll(async () => {
    if (newsId) await prisma.currentAffair.delete({ where: { id: newsId } });
    if (questionId) await prisma.pYQQuestion.delete({ where: { id: questionId } });
    await prisma.pYQPaper.deleteMany({ where: { paperName: `Workflow Paper ${suffix}` } });
    await prisma.user.deleteMany({ where: { id: { in: [adminId, studentId] } } });
    await prisma.$disconnect();
  });

  it('blocks a student from admin operations', async () => {
    const response = await request(app).post('/api/v1/admin/news').set('Authorization', `Bearer ${studentToken}`).send({});
    expect(response.status).toBe(403);
  });

  it('publishes news and a PYQ, maps them, and persists a practice attempt', async () => {
    const news = await request(app).post('/api/v1/admin/news').set('Authorization', `Bearer ${adminToken}`).send({ headlineEn: `Workflow news ${suffix}`, summaryEn: 'Verified workflow summary', contentEn: 'Verified workflow content', sourceName: 'Workflow source', publishedAt: new Date().toISOString(), examinationIds: [examinationId] });
    expect(news.status).toBe(201); newsId = news.body.data.id;
    expect((await request(app).post(`/api/v1/admin/news/${newsId}/publish`).set('Authorization', `Bearer ${adminToken}`)).status).toBe(200);

    const pyq = await request(app).post('/api/v1/admin/pyqs').set('Authorization', `Bearer ${adminToken}`).send({ examinationId, year: 2099, paperName: `Workflow Paper ${suffix}`, questionEn: `Workflow question ${suffix}`, options: [{ label: 'A', textEn: 'Correct' }, { label: 'B', textEn: 'Incorrect' }], correctLabel: 'A' });
    expect(pyq.status).toBe(201); questionId = pyq.body.data.id;
    expect((await request(app).post(`/api/v1/admin/pyqs/${questionId}/publish`).set('Authorization', `Bearer ${adminToken}`)).status).toBe(200);

    const mapping = await request(app).post(`/api/v1/admin/news/${newsId}/mappings`).set('Authorization', `Bearer ${adminToken}`).send({ pyqQuestionId: questionId, examinationId, relevanceNote: 'Tests the conceptual relationship.' });
    expect(mapping.status).toBe(201);
    expect((await request(app).post(`/api/v1/admin/news/${newsId}/mappings`).set('Authorization', `Bearer ${adminToken}`).send({ pyqQuestionId: questionId, examinationId, relevanceNote: 'Duplicate.' })).status).toBe(409);

    const article = await request(app).get(`/api/v1/news/${newsId}`);
    expect(article.status).toBe(200); expect(article.body.data.mappings).toHaveLength(1);
    let found = false; let practiceStatus = 0;
    for (let page = 1, pages = 1; page <= pages && !found; page += 1) { // the list is unordered, so look through every page (the database may hold real questions too)
      const practice = await request(app).get(`/api/v1/practice/questions?pageSize=50&page=${page}`);
      practiceStatus = practice.status; pages = practice.body.meta?.totalPages ?? 1; found = practice.body.data.some((item: { id: string }) => item.id === questionId);
    }
    expect(practiceStatus).toBe(200); expect(found).toBe(true);
    const selectedOptionId = pyq.body.data.options.find((item: { label: string }) => item.label === 'B').id;
    const submitted = await request(app).post('/api/v1/practice/attempts').set('Authorization', `Bearer ${studentToken}`).send({ pyqQuestionId: questionId, selectedOptionId });
    expect(submitted.status).toBe(201); expect(submitted.body.data.isCorrect).toBe(false);
    const attempts = await request(app).get('/api/v1/practice/attempts').set('Authorization', `Bearer ${studentToken}`);
    expect(attempts.status).toBe(200); expect(attempts.body.data.some((item: { pyqQuestionId: string }) => item.pyqQuestionId === questionId)).toBe(true);
  });
});
