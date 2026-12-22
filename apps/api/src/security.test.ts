import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { env } from './config/env';
import { prisma } from './lib/prisma';
import { app } from './server';

const suffix = `security-${Date.now()}`;
let examinationId = ''; let adminToken = ''; let studentToken = ''; let otherStudentToken = ''; let studentId = ''; let otherStudentId = ''; let newsId = ''; let questionId = ''; let paperName = '';

/** Finds a question in the practice list by walking every page, because the pool also holds other suites' published questions and no single page is guaranteed to contain it. */
async function findPracticeQuestion(id: string) {
  for (let page = 1, pages = 1; page <= pages; page += 1) {
    const response = await request(app).get(`/api/v1/practice/questions?pageSize=50&page=${page}`);
    pages = response.body.meta?.totalPages ?? 1;
    const found = response.body.data.find((item: { id: string }) => item.id === id);
    if (found) return found;
  }
  return undefined;
}

describe('authentication and public data security', () => {
  beforeAll(async () => {
    const examination = await prisma.examination.findUniqueOrThrow({ where: { code: 'UPPCS' } }); examinationId = examination.id;
    const passwordHash = await bcrypt.hash('security-password-123', 4);
    const admin = await prisma.user.create({ data: { email: `admin-${suffix}@example.com`, name: 'Security Admin', passwordHash, role: 'ADMIN' } });
    const student = await prisma.user.create({ data: { email: `student-${suffix}@example.com`, name: 'Security Student', passwordHash, role: 'STUDENT' } }); studentId = student.id;
    const otherStudent = await prisma.user.create({ data: { email: `other-${suffix}@example.com`, name: 'Other Student', passwordHash, role: 'STUDENT' } }); otherStudentId = otherStudent.id;
    adminToken = (await request(app).post('/api/v1/auth/login').send({ email: admin.email, password: 'security-password-123' })).body.data.token;
    studentToken = (await request(app).post('/api/v1/auth/login').send({ email: student.email, password: 'security-password-123' })).body.data.token;
    otherStudentToken = (await request(app).post('/api/v1/auth/login').send({ email: otherStudent.email, password: 'security-password-123' })).body.data.token;
  });
  afterAll(async () => { if (newsId) await prisma.currentAffair.delete({ where: { id: newsId } }); if (questionId) await prisma.pYQQuestion.delete({ where: { id: questionId } }); if (paperName) await prisma.pYQPaper.deleteMany({ where: { paperName } }); await prisma.user.deleteMany({ where: { id: { in: [studentId, otherStudentId] } } }); await prisma.user.deleteMany({ where: { email: `admin-${suffix}@example.com` } }); await prisma.$disconnect(); });

  it('rejects admin access for students, invalid tokens, and expired tokens', async () => {
    expect((await request(app).get('/api/v1/admin/dashboard').set('Authorization', `Bearer ${studentToken}`)).status).toBe(403);
    expect((await request(app).get('/api/v1/admin/dashboard')).status).toBe(401);
    expect((await request(app).get('/api/v1/bookmarks').set('Authorization', 'Bearer invalid-token')).status).toBe(401);
    const expired = jwt.sign({ id: studentId, role: 'STUDENT' }, env.JWT_SECRET, { expiresIn: -1 });
    expect((await request(app).get('/api/v1/bookmarks').set('Authorization', `Bearer ${expired}`)).status).toBe(401);
  });

  it('hides unpublished content and answer keys from public responses', async () => {
    const news = await request(app).post('/api/v1/admin/news').set('Authorization', `Bearer ${adminToken}`).send({ headlineEn: `Unpublished news ${suffix}`, summaryEn: 'Draft', contentEn: 'Draft', sourceName: 'Test', publishedAt: new Date().toISOString() }); expect(news.status).toBe(201); newsId = news.body.data.id;
    const paperNameValue = `Security Paper ${suffix}`; paperName = paperNameValue;
    const pyq = await request(app).post('/api/v1/admin/pyqs').set('Authorization', `Bearer ${adminToken}`).send({ examinationId, year: 2098, paperName: paperNameValue, questionEn: `Security question ${suffix}`, structuredData: { correct: 'A' }, options: [{ label: 'A', textEn: 'Answer A' }, { label: 'B', textEn: 'Answer B' }], correctLabel: 'A' }); expect(pyq.status).toBe(201); questionId = pyq.body.data.id;
    expect((await request(app).get(`/api/v1/news/${newsId}`)).status).toBe(404); expect((await request(app).get(`/api/v1/pyqs/${questionId}`)).status).toBe(404);
    await request(app).post(`/api/v1/admin/news/${newsId}/publish`).set('Authorization', `Bearer ${adminToken}`); await request(app).post(`/api/v1/admin/pyqs/${questionId}/publish`).set('Authorization', `Bearer ${adminToken}`);
    const detail = await request(app).get(`/api/v1/pyqs/${questionId}`); expect(detail.status).toBe(200); expect(detail.body.data).not.toHaveProperty('correctOptionId'); expect(detail.body.data).not.toHaveProperty('structuredData');
    const exposed = await findPracticeQuestion(questionId); expect(exposed).toBeTruthy(); expect(exposed).not.toHaveProperty('correctOptionId');
  });

  it('exposes the paper answer key kind to students but never the key, source text, structured data or reviewer metadata', async () => {
    await prisma.pYQPaper.updateMany({ where: { paperName }, data: { answerKeyKind: 'UNOFFICIAL' } });
    const forbidden = ['correctOptionId', 'correctOption', 'sourceText', 'structuredData', 'reviewedById', 'reviewedAt', 'reviewNote', 'createdById'];
    const keysOf = (value: unknown): string[] => (Array.isArray(value) ? value.flatMap(keysOf) : value && typeof value === 'object' ? Object.entries(value).flatMap(([key, inner]) => [key, ...keysOf(inner)]) : []);
    const detail = await request(app).get(`/api/v1/pyqs/${questionId}`);
    expect(detail.body.data.paper.answerKeyKind).toBe('UNOFFICIAL');
    const list = await request(app).get('/api/v1/pyqs?page=1&pageSize=50&year=2098');
    const listed = list.body.data.find((item: { id: string }) => item.id === questionId);
    expect(listed.paper.answerKeyKind).toBe('UNOFFICIAL');
    const practiced = await findPracticeQuestion(questionId);
    expect(practiced.paper.answerKeyKind).toBe('UNOFFICIAL');
    for (const body of [detail.body.data, listed, practiced]) for (const key of forbidden) expect(keysOf(body)).not.toContain(key);
  });

  it('scopes bookmarks and attempts to their authenticated users', async () => {
    await request(app).post('/api/v1/bookmarks').set('Authorization', `Bearer ${studentToken}`).send({ type: 'news', id: newsId });
    const studentBookmarks = await request(app).get('/api/v1/bookmarks').set('Authorization', `Bearer ${studentToken}`); const otherBookmarks = await request(app).get('/api/v1/bookmarks').set('Authorization', `Bearer ${otherStudentToken}`);
    expect(studentBookmarks.body.data.news.some((item: { currentAffairId: string }) => item.currentAffairId === newsId)).toBe(true); expect(otherBookmarks.body.data.news.some((item: { currentAffairId: string }) => item.currentAffairId === newsId)).toBe(false);
    const option = await prisma.questionOption.findFirstOrThrow({ where: { questionId } }); await request(app).post('/api/v1/practice/attempts').set('Authorization', `Bearer ${studentToken}`).send({ pyqQuestionId: questionId, selectedOptionId: option.id }); const otherAttempts = await request(app).get('/api/v1/practice/attempts').set('Authorization', `Bearer ${otherStudentToken}`); expect(otherAttempts.body.data.some((item: { pyqQuestionId: string }) => item.pyqQuestionId === questionId)).toBe(false);
  });
});
