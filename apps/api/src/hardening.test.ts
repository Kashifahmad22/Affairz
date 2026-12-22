import bcrypt from 'bcryptjs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { prisma } from './lib/prisma';
import { app } from './server';

const suffix = `hardening-${Date.now()}`;
const password = 'hardening-password-123';
const bad = 'not-a-uuid';
let adminToken = ''; let studentToken = ''; let examinationId = '';
let mcqId = ''; let mcqOptionId = ''; let descriptiveId = ''; let newsId = ''; let practiceQuestionId = ''; let paperName = '';
const adminId: string[] = [];
const asAdmin = () => ({ Authorization: `Bearer ${adminToken}` });
const asStudent = () => ({ Authorization: `Bearer ${studentToken}` });
const EXPLANATION = `Because option A is right ${suffix}`;
const MODEL_ANSWER = `Model answer outline ${suffix}`;

/** Every explanation/answer-key field name that must never appear in a response before an attempt. */
const keysOf = (value: unknown): string[] => (Array.isArray(value) ? value.flatMap(keysOf) : value && typeof value === 'object' ? Object.entries(value).flatMap(([key, inner]) => [key, ...keysOf(inner)]) : []);
const REVEALING = ['correctOptionId', 'correctLabel', 'explanationEn', 'explanationHi', 'structuredData', 'sourceText', 'aiDrafted'];

describe('malformed identifiers and answer protection', () => {
  beforeAll(async () => {
    examinationId = (await prisma.examination.findUniqueOrThrow({ where: { code: 'UPPCS' } })).id;
    const passwordHash = await bcrypt.hash(password, 4);
    const admin = await prisma.user.create({ data: { email: `admin-${suffix}@example.com`, name: 'Hardening Admin', passwordHash, role: 'ADMIN' } }); adminId.push(admin.id);
    const student = await prisma.user.create({ data: { email: `student-${suffix}@example.com`, name: 'Hardening Student', passwordHash, role: 'STUDENT' } }); adminId.push(student.id);
    adminToken = (await request(app).post('/api/v1/auth/login').send({ email: admin.email, password })).body.data.token;
    studentToken = (await request(app).post('/api/v1/auth/login').send({ email: student.email, password })).body.data.token;
    paperName = `Hardening Paper ${suffix}`;
    const publish = async (id: string) => { await request(app).post(`/api/v1/admin/pyqs/${id}/verify`).set(asAdmin()); await request(app).post(`/api/v1/admin/pyqs/${id}/publish`).set(asAdmin()); };
    const mcq = await request(app).post('/api/v1/admin/pyqs').set(asAdmin()).send({ examinationId, year: 2097, paperName, questionNumber: 1, questionEn: `MCQ ${suffix}`, explanationEn: EXPLANATION, explanationHi: EXPLANATION, options: [{ label: 'A', textEn: 'One' }, { label: 'B', textEn: 'Two' }], correctLabel: 'A' });
    expect(mcq.status).toBe(201); mcqId = mcq.body.data.id; await publish(mcqId);
    mcqOptionId = (await prisma.questionOption.findFirstOrThrow({ where: { questionId: mcqId, label: 'A' } })).id;
    const descriptive = await request(app).post('/api/v1/admin/pyqs').set(asAdmin()).send({ examinationId, year: 2097, paperName: `${paperName} Mains`, questionNumber: 2, format: 'DESCRIPTIVE', questionEn: `Descriptive ${suffix}`, explanationEn: MODEL_ANSWER });
    expect(descriptive.status).toBe(201); descriptiveId = descriptive.body.data.id; await publish(descriptiveId);
    const news = await request(app).post('/api/v1/admin/news').set(asAdmin()).send({ headlineEn: `Hardening news ${suffix}`, summaryEn: 'Summary', contentEn: 'Content', sourceName: 'Test', publishedAt: new Date().toISOString() });
    expect(news.status).toBe(201); newsId = news.body.data.id;
    await request(app).post(`/api/v1/admin/news/${newsId}/publish`).set(asAdmin());
    const mapping = await request(app).post(`/api/v1/admin/news/${newsId}/mappings`).set(asAdmin()).send({ pyqQuestionId: mcqId, examinationId, relevanceNote: 'Related', relevanceStrength: 'HIGH' });
    expect(mapping.status).toBe(201);
    const practice = await prisma.newsPracticeQuestion.create({ data: { currentAffairId: newsId, position: 1, format: 'SINGLE_CORRECT', questionEn: `Practice ${suffix}`, options: [{ label: 'A', textEn: 'x' }, { label: 'B', textEn: 'y' }], correctLabel: 'A', explanationEn: `CA explanation ${suffix}`, published: true, aiDrafted: true } });
    practiceQuestionId = practice.id;
  });
  afterAll(async () => {
    await prisma.questionAttempt.deleteMany({ where: { userId: { in: adminId } } });
    await prisma.userBookmark.deleteMany({ where: { userId: { in: adminId } } });
    if (newsId) await prisma.currentAffair.delete({ where: { id: newsId } });
    await prisma.pYQQuestion.deleteMany({ where: { id: { in: [mcqId, descriptiveId].filter(Boolean) } } });
    await prisma.pYQPaper.deleteMany({ where: { paperName: { startsWith: `Hardening Paper ${suffix}` } } });
    await prisma.user.deleteMany({ where: { id: { in: adminId } } });
  });

  it('F4: public detail routes answer 404 JSON for malformed ids, never 500', async () => {
    for (const path of [`/api/v1/news/${bad}`, `/api/v1/pyqs/zzz`, `/api/v1/news/${bad}/related-pyqs`, `/api/v1/news/${bad}/similar-pyqs`]) {
      const response = await request(app).get(path);
      expect(response.status, path).toBe(404);
      expect(response.body).toEqual({ success: false, error: { message: 'Not found' } });
    }
    expect((await request(app).post(`/api/v1/news/practice/${bad}/check`).send({ label: 'A' })).status).toBe(404);
    expect((await request(app).post(`/api/v1/news/editions/${bad}/reveal`).send({ part: 'pairs' })).status).toBe(404);
  });

  it('F4: student and admin routes answer 400 for malformed ids and bodies, with no database text', async () => {
    const calls: [string, string, object?][] = [
      ['delete', `/api/v1/bookmarks/pyq/${bad}`], ['delete', `/api/v1/bookmarks/news/${bad}`], ['post', '/api/v1/bookmarks', { type: 'pyq', id: bad }],
      ['patch', `/api/v1/admin/news/${bad}`, { headlineEn: 'x' }], ['delete', `/api/v1/admin/news/${bad}`], ['post', `/api/v1/admin/news/${bad}/verify`], ['post', `/api/v1/admin/news/${bad}/publish`], ['delete', `/api/v1/admin/news/practice-questions/${bad}`],
      ['patch', `/api/v1/admin/pyqs/${bad}`, { questionEn: 'x' }], ['delete', `/api/v1/admin/pyqs/${bad}`], ['post', `/api/v1/admin/pyqs/${bad}/verify`], ['post', `/api/v1/admin/pyqs/${bad}/publish`],
      ['patch', `/api/v1/admin/sources/${bad}`, { name: 'x' }],
      ['get', `/api/v1/admin/news/${bad}/mappings`], ['post', `/api/v1/admin/news/${bad}/mappings`, { pyqQuestionId: mcqId, examinationId, relevanceNote: 'x' }], ['patch', `/api/v1/admin/news/${bad}/mappings/${bad}`, { relevanceNote: 'x' }], ['delete', `/api/v1/admin/news/${newsId}/mappings/${bad}`],
      ['get', `/api/v1/admin/imports/${bad}/items`], ['get', `/api/v1/admin/imports/${bad}/suggestions`], ['post', `/api/v1/admin/imports/${bad}/publish-approved`], ['post', `/api/v1/admin/imports/${bad}/approve-all`, {}], ['post', `/api/v1/admin/imports/items/${bad}/approve`, {}], ['post', `/api/v1/admin/imports/items/${bad}/reject`, {}],
      ['get', `/api/v1/admin/eval/runs/${bad}`], ['get', `/api/v1/admin/students/${bad}/audit`], ['patch', `/api/v1/admin/subjects/${bad}`, { nameEn: 'x' }], ['patch', `/api/v1/admin/topics/${bad}`, { nameEn: 'x' }],
      ['get', '/api/v1/admin/pyqs?subjectId=zzz'], ['get', '/api/v1/admin/pyqs?year=abc'], ['get', '/api/v1/pyqs?year=abc'], ['get', '/api/v1/catalog/topics?subjectId=zzz'],
    ];
    for (const [method, path, body] of calls) {
      const response = await (request(app) as unknown as Record<string, (p: string) => request.Test>)[method]!(path).set(asAdmin()).send(body);
      expect(response.status, `${method} ${path}`).toBe(400);
      expect(response.body.success).toBe(false);
      expect(JSON.stringify(response.body)).not.toMatch(/prisma|invalid `|uuid.*syntax|P20\d\d/i);
    }
    // Student-scoped routes with malformed ids in bodies
    expect((await request(app).post('/api/v1/practice/attempts').set(asStudent()).send({ pyqQuestionId: bad, selectedOptionId: null })).status).toBe(400);
    expect((await request(app).post('/api/v1/practice/check').send({ pyqQuestionId: bad, selectedOptionId: null })).status).toBe(400);
  });

  it('F4: the error handler maps Prisma validation and malformed-uuid errors to 400 without leaking details', async () => {
    const { errorHandler } = await import('./middleware/error');
    const respond = (error: unknown) => { let status = 0; let body: unknown; const res = { status(code: number) { status = code; return res; }, json(value: unknown) { body = value; return res; } }; errorHandler(error, {} as never, res as never, (() => undefined) as never); return { status, body }; };
    expect(respond(Object.assign(new Error('Invalid `prisma.x.findFirst()` invocation: secret'), { name: 'PrismaClientValidationError' })).status).toBe(400);
    expect(respond(Object.assign(new Error('Inconsistent column data: invalid input syntax for type uuid'), { code: 'P2023' })).status).toBe(400);
    const unknown = respond(new Error('connection string postgres://user:pw@host'));
    expect(unknown.status).toBe(500);
    expect(JSON.stringify(unknown.body)).not.toContain('postgres');
  });

  it('F5: public PYQ list and detail never carry an objective question explanation before an attempt', async () => {
    const detail = await request(app).get(`/api/v1/pyqs/${mcqId}`);
    expect(detail.status).toBe(200);
    expect(JSON.stringify(detail.body)).not.toContain(EXPLANATION);
    const list = await request(app).get('/api/v1/pyqs?year=2097&pageSize=50');
    expect(list.body.data.some((item: { id: string }) => item.id === mcqId)).toBe(true);
    for (const item of list.body.data) { expect(item).not.toHaveProperty('explanationEn'); expect(item).not.toHaveProperty('explanationHi'); }
  });

  it('F5: a descriptive (Mains) question keeps its model answer on the detail page only', async () => {
    const detail = await request(app).get(`/api/v1/pyqs/${descriptiveId}`);
    expect(detail.status).toBe(200); expect(detail.body.data.explanationEn).toBe(MODEL_ANSWER);
    const list = await request(app).get('/api/v1/pyqs?year=2097&pageSize=50');
    expect(JSON.stringify(list.body)).not.toContain(MODEL_ANSWER);
  });

  it('F5: sweep of every endpoint that returns PYQ data exposes no explanation or key for an objective question', async () => {
    const bookmark = await request(app).post('/api/v1/bookmarks').set(asStudent()).send({ type: 'pyq', id: mcqId }); expect(bookmark.status).toBe(201);
    const attemptOptions = await prisma.questionOption.findMany({ where: { questionId: mcqId } });
    // History must stay free of explanations even after the student has attempted the question.
    const saved = await request(app).post('/api/v1/practice/attempts').set(asStudent()).send({ pyqQuestionId: mcqId, selectedOptionId: attemptOptions[0]!.id, mode: 'PRACTICE' });
    expect(saved.status).toBe(201);
    const endpoints = [
      '/api/v1/pyqs?year=2097&pageSize=50', `/api/v1/pyqs/${mcqId}`, `/api/v1/news/${newsId}`, `/api/v1/news/${newsId}/related-pyqs`, `/api/v1/news/${newsId}/similar-pyqs`,
      '/api/v1/practice/questions?pageSize=50', '/api/v1/practice/next?year=2097', '/api/v1/practice/session?source=PYQ&count=50&year=2097',
      '/api/v1/bookmarks', '/api/v1/practice/attempts',
    ];
    let reachedMcq = 0;
    for (const path of endpoints) {
      const response = await request(app).get(path).set(asStudent());
      expect(response.status, path).toBe(200);
      const text = JSON.stringify(response.body);
      if (text.includes(`MCQ ${suffix}`)) reachedMcq++;
      expect(text, path).not.toContain(EXPLANATION);
      expect(text, path).not.toContain(`CA explanation ${suffix}`);
      for (const key of ['correctOptionId', 'correctLabel', 'structuredData', 'aiDrafted']) expect(keysOf(response.body), `${path} ${key}`).not.toContain(key);
    }
    expect(reachedMcq).toBeGreaterThanOrEqual(5); // the sweep really saw the question, not just empty lists
    const related = await request(app).get(`/api/v1/news/${newsId}/related-pyqs`);
    for (const key of REVEALING) expect(keysOf(related.body)).not.toContain(key);
  });

  it('F5: the explanation is still revealed in the reply to an attempt', async () => {
    const wrong = await prisma.questionOption.findFirstOrThrow({ where: { questionId: mcqId, label: 'B' } });
    const checked = await request(app).post('/api/v1/practice/check').send({ pyqQuestionId: mcqId, selectedOptionId: wrong.id });
    expect(checked.status).toBe(200);
    expect(checked.body.data).toMatchObject({ isCorrect: false, correctOptionId: mcqOptionId, explanationEn: EXPLANATION });
    const caCheck = await request(app).post(`/api/v1/news/practice/${practiceQuestionId}/check`).send({ label: 'B' });
    expect(caCheck.body.data).toMatchObject({ correct: false, correctLabel: 'A', explanationEn: `CA explanation ${suffix}` });
  });

  it('F16: student-facing article practice questions no longer expose internal AI metadata', async () => {
    const detail = await request(app).get(`/api/v1/news/${newsId}`);
    expect(detail.body.data.practiceQuestions.length).toBe(1);
    expect(keysOf(detail.body.data.practiceQuestions)).not.toContain('aiDrafted');
  });

  it('F11: the admin import list returns the uploader and stored file name', async () => {
    const hash = 'b'.repeat(64);
    const staged = await request(app).post('/api/v1/admin/imports').set(asAdmin()).send({ formatVersion: 1, kind: 'PYQ', toolVersion: 'synthetic-0', file: { name: `hardening-${suffix}.pdf`, sha256: hash }, paper: { year: 2096, stage: 'PRELIMS', paperCode: `H-${suffix}`, heldOn: '2096-01-01', answerKeyKind: 'NONE' }, items: [{ questionNumber: 1, questionEn: `Import ${suffix}`, format: 'SINGLE_CORRECT', extractionMethod: 'MANUAL', options: [{ label: 'A', textEn: 'a' }, { label: 'B', textEn: 'b' }], answerLabel: 'A' }] });
    try {
      expect(staged.status, JSON.stringify(staged.body)).toBe(201);
      const list = await request(app).get('/api/v1/admin/imports').set(asAdmin());
      const row = list.body.data.find((batch: { id: string }) => batch.id === staged.body.data.batch.id);
      expect(row.fileName).toBe(`hardening-${suffix}.pdf`);
      expect(row.createdBy).toEqual({ id: adminId[0], name: 'Hardening Admin', email: `admin-${suffix}@example.com` });
      expect(JSON.stringify(list.body)).not.toMatch(/passwordHash/);
    } finally { if (staged.body?.data?.batch?.id) await prisma.importBatch.delete({ where: { id: staged.body.data.batch.id } }).catch(() => undefined); }
  });
});
