import bcrypt from 'bcryptjs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { prisma } from './lib/prisma';
import { app } from './server';

const suffix = `regression-${Date.now()}`;
const paperName = `Regression Paper ${suffix}`;
const password = 'regression-password-123';
let examinationId = '';
let adminId = '';
let studentId = '';
let adminToken = '';
let studentToken = '';
const newsIds: string[] = [];
const questionIds: string[] = [];

const asAdmin = () => ({ Authorization: `Bearer ${adminToken}` });
const asStudent = () => ({ Authorization: `Bearer ${studentToken}` });
const forbiddenPyqKeys = ['correctOptionId', 'structuredData', 'verificationStatus', 'publicationStatus'];

async function createNews(publish: boolean, extra: Record<string, unknown> = {}) {
  const response = await request(app).post('/api/v1/admin/news').set(asAdmin()).send({ headlineEn: `Regression news ${suffix}`, summaryEn: 'Summary', contentEn: 'Content', sourceName: 'Regression source', publishedAt: new Date().toISOString(), ...extra });
  expect(response.status).toBe(201);
  newsIds.push(response.body.data.id);
  if (publish) expect((await request(app).post(`/api/v1/admin/news/${response.body.data.id}/publish`).set(asAdmin())).status).toBe(200);
  return response.body.data as { id: string };
}

async function createQuestion(publish: boolean, extra: Record<string, unknown> = {}) {
  const response = await request(app).post('/api/v1/admin/pyqs').set(asAdmin()).send({ examinationId, year: 2096, paperName, questionEn: `Regression question ${suffix}`, structuredData: { hidden: true }, options: [{ label: 'A', textEn: 'Option A' }, { label: 'B', textEn: 'Option B' }], correctLabel: 'B', ...extra });
  expect(response.status).toBe(201);
  questionIds.push(response.body.data.id);
  if (publish) expect((await request(app).post(`/api/v1/admin/pyqs/${response.body.data.id}/publish`).set(asAdmin())).status).toBe(200);
  return response.body.data as { id: string; correctOptionId: string; options: { id: string; label: string }[] };
}

describe('phase 0 regressions', () => {
  beforeAll(async () => {
    examinationId = (await prisma.examination.findUniqueOrThrow({ where: { code: 'UPPCS' } })).id;
    const passwordHash = await bcrypt.hash(password, 4);
    adminId = (await prisma.user.create({ data: { email: `admin-${suffix}@example.com`, name: 'Regression Admin', passwordHash, role: 'ADMIN' } })).id;
    studentId = (await prisma.user.create({ data: { email: `student-${suffix}@example.com`, name: 'Regression Student', passwordHash } })).id;
    adminToken = (await request(app).post('/api/v1/auth/login').send({ email: `admin-${suffix}@example.com`, password })).body.data.token;
    studentToken = (await request(app).post('/api/v1/auth/login').send({ email: `student-${suffix}@example.com`, password })).body.data.token;
  });

  afterAll(async () => {
    await prisma.currentAffair.deleteMany({ where: { id: { in: newsIds } } });
    await prisma.pYQQuestion.deleteMany({ where: { id: { in: questionIds } } });
    await prisma.pYQPaper.deleteMany({ where: { paperName } });
    await prisma.user.deleteMany({ where: { id: { in: [adminId, studentId] } } });
    await prisma.$disconnect();
  });

  it('redacts answer keys from news detail and related PYQs', async () => {
    const news = await createNews(true);
    const question = await createQuestion(true);
    expect((await request(app).post(`/api/v1/admin/news/${news.id}/mappings`).set(asAdmin()).send({ pyqQuestionId: question.id, examinationId, relevanceNote: 'Regression mapping' })).status).toBe(201);

    const detail = await request(app).get(`/api/v1/news/${news.id}`);
    expect(detail.status).toBe(200);
    expect(detail.body.data.mappings).toHaveLength(1);
    for (const key of forbiddenPyqKeys) expect(detail.body.data.mappings[0].pyqQuestion).not.toHaveProperty(key);

    const related = await request(app).get(`/api/v1/news/${news.id}/related-pyqs`);
    expect(related.status).toBe(200);
    expect(related.body.data).toHaveLength(1);
    for (const key of forbiddenPyqKeys) expect(related.body.data[0].pyqQuestion).not.toHaveProperty(key);
  });

  it('only replaces the relation types sent in a news update', async () => {
    const news = await createNews(false, { examinationIds: [examinationId] });
    const updated = await request(app).patch(`/api/v1/admin/news/${news.id}`).set(asAdmin()).send({ subjectIds: [] });
    expect(updated.status).toBe(200);
    expect(updated.body.data.examinations).toHaveLength(1);
  });

  it('keeps the correct answer when PYQ options are replaced without a correct label', async () => {
    const question = await createQuestion(false);
    const updated = await request(app).patch(`/api/v1/admin/pyqs/${question.id}`).set(asAdmin()).send({ options: [{ label: 'A', textEn: 'Edited A' }, { label: 'B', textEn: 'Edited B' }] });
    expect(updated.status).toBe(200);
    const correct = updated.body.data.options.find((option: { id: string }) => option.id === updated.body.data.correctOptionId);
    expect(correct?.label).toBe('B');
  });

  it('rejects bookmarks for unpublished content and redacts bookmarked PYQs', async () => {
    const draftNews = await createNews(false);
    const draftQuestion = await createQuestion(false);
    expect((await request(app).post('/api/v1/bookmarks').set(asStudent()).send({ type: 'news', id: draftNews.id })).status).toBe(404);
    expect((await request(app).post('/api/v1/bookmarks').set(asStudent()).send({ type: 'pyq', id: draftQuestion.id })).status).toBe(404);

    const question = await createQuestion(true);
    expect((await request(app).post('/api/v1/bookmarks').set(asStudent()).send({ type: 'pyq', id: question.id })).status).toBe(201);
    const bookmarks = await request(app).get('/api/v1/bookmarks').set(asStudent());
    const saved = bookmarks.body.data.pyqs.find((item: { pyqQuestionId: string }) => item.pyqQuestionId === question.id);
    expect(saved).toBeTruthy();
    for (const key of forbiddenPyqKeys) expect(saved.pyqQuestion).not.toHaveProperty(key);
  });

  it('rejects practice attempts with an option from another question', async () => {
    const question = await createQuestion(true);
    const other = await createQuestion(true);
    const foreignOption = other.options[0].id;
    const response = await request(app).post('/api/v1/practice/attempts').set(asStudent()).send({ pyqQuestionId: question.id, selectedOptionId: foreignOption });
    expect(response.status).toBe(400);
    const attempts = await request(app).get('/api/v1/practice/attempts').set(asStudent());
    for (const attempt of attempts.body.data) expect(attempt.pyqQuestion).not.toHaveProperty('correctOptionId');
  });

  it('uses the current database role instead of the role inside the token', async () => {
    const email = `demoted-${suffix}@example.com`;
    const demoted = await prisma.user.create({ data: { email, name: 'Demoted Admin', passwordHash: await bcrypt.hash(password, 4), role: 'ADMIN' } });
    try {
      const token = (await request(app).post('/api/v1/auth/login').send({ email, password })).body.data.token;
      expect((await request(app).get('/api/v1/admin/dashboard').set('Authorization', `Bearer ${token}`)).status).toBe(200);
      await prisma.user.update({ where: { id: demoted.id }, data: { role: 'STUDENT' } });
      expect((await request(app).get('/api/v1/admin/dashboard').set('Authorization', `Bearer ${token}`)).status).toBe(403);
      await prisma.user.delete({ where: { id: demoted.id } });
      expect((await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${token}`)).status).toBe(401);
    } finally {
      await prisma.user.deleteMany({ where: { id: demoted.id } });
    }
  });

  it('returns 404 for unknown API routes instead of an auth error', async () => {
    const response = await request(app).get('/api/v1/does-not-exist');
    expect(response.status).toBe(404);
  });
});
