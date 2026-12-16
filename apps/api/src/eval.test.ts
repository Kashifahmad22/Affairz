import bcrypt from 'bcryptjs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { prisma } from './lib/prisma';
import { app } from './server';

const suffix = `eval-${Date.now()}`;
const paperName = `Synthetic Eval Paper ${suffix}`;
const password = 'eval-password-123';
let examinationId = '';
let adminId = '';
let studentId = '';
let adminToken = '';
let studentToken = '';
let paperId = '';
const newsIds: string[] = [];
const questionIds: string[] = [];
const runIds: string[] = [];
const asAdmin = () => ({ Authorization: `Bearer ${adminToken}` });
const asStudent = () => ({ Authorization: `Bearer ${studentToken}` });

async function createNews(extra: Record<string, unknown> = {}) {
  const r = await request(app).post('/api/v1/admin/news').set(asAdmin()).send({ headlineEn: `Synthetic headline ${suffix}`, summaryEn: 'Synthetic summary', contentEn: 'Synthetic content', sourceName: 'Synthetic source', publishedAt: new Date().toISOString(), ...extra });
  expect(r.status).toBe(201);
  newsIds.push(r.body.data.id);
  return r.body.data.id as string;
}
async function createQuestion(verified: boolean) {
  const q = await prisma.pYQQuestion.create({
    data: { paperId, questionEn: `Synthetic question ${suffix}`, verificationStatus: verified ? 'VERIFIED' : 'DRAFT', options: { create: [{ label: 'A', textEn: `Synthetic option A ${suffix}` }, { label: 'B', textEn: 'Synthetic option B' }] } },
  });
  questionIds.push(q.id);
  return q.id;
}

describe('evaluation judgments, export and runs', () => {
  beforeAll(async () => {
    examinationId = (await prisma.examination.findUniqueOrThrow({ where: { code: 'UPPCS' } })).id;
    const passwordHash = await bcrypt.hash(password, 4);
    adminId = (await prisma.user.create({ data: { email: `admin-${suffix}@example.com`, name: 'Eval Admin', passwordHash, role: 'ADMIN' } })).id;
    studentId = (await prisma.user.create({ data: { email: `student-${suffix}@example.com`, name: 'Eval Student', passwordHash } })).id;
    adminToken = (await request(app).post('/api/v1/auth/login').send({ email: `admin-${suffix}@example.com`, password })).body.data.token;
    studentToken = (await request(app).post('/api/v1/auth/login').send({ email: `student-${suffix}@example.com`, password })).body.data.token;
    paperId = (await prisma.pYQPaper.create({ data: { examinationId, year: 2095, paperName, stage: 'PRELIMS', paperCode: 'SYN', heldOn: new Date('2095-06-15'), verificationStatus: 'VERIFIED' } })).id;
  });

  afterAll(async () => {
    await prisma.evalRun.deleteMany({ where: { id: { in: runIds } } });
    await prisma.currentAffair.deleteMany({ where: { id: { in: newsIds } } });
    await prisma.pYQQuestion.deleteMany({ where: { id: { in: questionIds } } });
    await prisma.pYQPaper.deleteMany({ where: { paperName } });
    await prisma.user.deleteMany({ where: { id: { in: [adminId, studentId] } } });
    await prisma.$disconnect();
  });

  it('creating a mapping records a judgment with its strength', async () => {
    const newsId = await createNews();
    const questionId = await createQuestion(true);
    const base = `/api/v1/admin/news/${newsId}/mappings`;
    expect((await request(app).post(base).set(asAdmin()).send({ pyqQuestionId: questionId, examinationId, relevanceNote: 'Synthetic', relevanceStrength: 'HIGH' })).status).toBe(201);
    const key = { currentAffairId_pyqQuestionId: { currentAffairId: newsId, pyqQuestionId: questionId } };
    const created = await prisma.evalJudgment.findUniqueOrThrow({ where: key });
    expect(created.label).toBe('HIGH');
    expect(created.judgedById).toBe(adminId);

    expect((await request(app).patch(`${base}/${questionId}`).set(asAdmin()).send({ relevanceStrength: 'LOW' })).status).toBe(200);
    expect((await prisma.evalJudgment.findUniqueOrThrow({ where: key })).label).toBe('LOW');

    expect((await request(app).delete(`${base}/${questionId}`).set(asAdmin())).status).toBe(204);
    expect(await prisma.evalJudgment.findUnique({ where: key })).toBeNull();
  });

  it('rejects re-pointing a mapping and keeps the judgment when strength is omitted', async () => {
    const newsId = await createNews();
    const q1 = await createQuestion(true);
    const q2 = await createQuestion(true);
    const base = `/api/v1/admin/news/${newsId}/mappings`;
    await request(app).post(base).set(asAdmin()).send({ pyqQuestionId: q1, examinationId, relevanceNote: 'Synthetic', relevanceStrength: 'HIGH' });
    const key = { currentAffairId_pyqQuestionId: { currentAffairId: newsId, pyqQuestionId: q1 } };
    const bad = await request(app).patch(`${base}/${q1}`).set(asAdmin()).send({ pyqQuestionId: q2, relevanceStrength: 'LOW' });
    expect(bad.status).toBe(400);
    expect((await prisma.evalJudgment.findUniqueOrThrow({ where: key })).label).toBe('HIGH');
    expect((await prisma.newsPYQMapping.findUniqueOrThrow({ where: key })).relevanceStrength).toBe('HIGH');
    expect(await prisma.newsPYQMapping.count({ where: { currentAffairId: newsId, pyqQuestionId: q2 } })).toBe(0);
    expect(await prisma.evalJudgment.count({ where: { currentAffairId: newsId, pyqQuestionId: q2 } })).toBe(0);
    expect((await request(app).patch(`${base}/${q1}`).set(asAdmin()).send({ relevanceNote: 'Synthetic edited' })).status).toBe(200);
    expect((await prisma.evalJudgment.findUniqueOrThrow({ where: key })).label).toBe('HIGH');
  });

  it('marking not related removes the mapping', async () => {
    const newsId = await createNews();
    const questionId = await createQuestion(true);
    await request(app).post(`/api/v1/admin/news/${newsId}/mappings`).set(asAdmin()).send({ pyqQuestionId: questionId, examinationId, relevanceNote: 'Synthetic' });
    const put = await request(app).put('/api/v1/admin/eval/judgments').set(asAdmin()).send({ currentAffairId: newsId, pyqQuestionId: questionId, label: 'NOT_RELATED', note: 'Synthetic note' });
    expect(put.status).toBe(200);
    expect(put.body.data.label).toBe('NOT_RELATED');
    expect(await prisma.newsPYQMapping.count({ where: { currentAffairId: newsId, pyqQuestionId: questionId } })).toBe(0);
    const list = await request(app).get(`/api/v1/admin/eval/judgments?currentAffairId=${newsId}`).set(asAdmin());
    expect(list.status).toBe(200);
    expect(list.body.data).toHaveLength(1);
    expect(list.body.data[0].label).toBe('NOT_RELATED');
    // A positive label keeps the pair and does not require a mapping
    const again = await request(app).put('/api/v1/admin/eval/judgments').set(asAdmin()).send({ currentAffairId: newsId, pyqQuestionId: questionId, label: 'MEDIUM' });
    expect(again.status).toBe(200);
    expect((await request(app).get(`/api/v1/admin/eval/judgments?currentAffairId=${newsId}`).set(asAdmin())).body.data[0].label).toBe('MEDIUM');
  });

  it('export includes verified items only and private text for admins', async () => {
    const verifiedNews = await createNews({ sourceText: `Synthetic private text ${suffix}`, headlineHi: 'सिंथेटिक शीर्षक' });
    const draftNews = await createNews();
    await prisma.currentAffair.update({ where: { id: verifiedNews }, data: { status: 'VERIFIED' } });
    const verifiedQ = await createQuestion(true);
    const draftQ = await createQuestion(false);
    await prisma.evalJudgment.create({ data: { currentAffairId: verifiedNews, pyqQuestionId: verifiedQ, label: 'HIGH', judgedById: adminId } });

    const res = await request(app).get('/api/v1/admin/eval/export').set(asAdmin());
    expect(res.status).toBe(200);
    const { articles, questions, judgments } = res.body.data;
    const article = articles.find((a: { id: string }) => a.id === verifiedNews);
    expect(article.text).toContain(`Synthetic private text ${suffix}`);
    expect(article.text).toContain('सिंथेटिक शीर्षक');
    expect(article).toHaveProperty('subjectIds');
    expect(article).toHaveProperty('contentKind');
    expect(articles.find((a: { id: string }) => a.id === draftNews)).toBeUndefined();
    const question = questions.find((q: { id: string }) => q.id === verifiedQ);
    expect(question.textEn).toContain(`Synthetic option A ${suffix}`);
    expect(question).toMatchObject({ stage: 'PRELIMS', year: 2095, paperCode: 'SYN' });
    expect(question.heldOn).toContain('2095-06-15');
    expect(questions.find((q: { id: string }) => q.id === draftQ)).toBeUndefined();
    expect(JSON.stringify(res.body)).not.toContain('correctOptionId');
    expect(judgments).toContainEqual({ currentAffairId: verifiedNews, pyqQuestionId: verifiedQ, label: 'HIGH' });
  });

  it('stores a run and returns its misses', async () => {
    const body = { kind: 'LINKING', method: 'bm25', params: { k1: 1.5, b: 0.75 }, gitSha: 'abc123', datasetSummary: { articles: 2 }, metrics: { 'recall@5': 0.5 }, misses: [{ q: 1 }, { q: 2 }] };
    const created = await request(app).post('/api/v1/admin/eval/runs').set(asAdmin()).send(body);
    expect(created.status).toBe(201);
    const id = created.body.data.id as string;
    runIds.push(id);
    const list = await request(app).get('/api/v1/admin/eval/runs?kind=LINKING').set(asAdmin());
    expect(list.status).toBe(200);
    const found = list.body.data.find((r: { id: string }) => r.id === id);
    expect(found.metrics).toEqual({ 'recall@5': 0.5 });
    expect(found).not.toHaveProperty('misses');
    const detail = await request(app).get(`/api/v1/admin/eval/runs/${id}`).set(asAdmin());
    expect(detail.body.data.misses).toHaveLength(2);
    expect((await request(app).get('/api/v1/admin/eval/runs?kind=BACKTEST').set(asAdmin())).body.data.find((r: { id: string }) => r.id === id)).toBeUndefined();
    expect((await request(app).post('/api/v1/admin/eval/runs').set(asAdmin()).send({ ...body, misses: Array.from({ length: 2001 }, () => ({})) })).status).toBe(400);
    expect((await request(app).get('/api/v1/admin/eval/runs/not-a-uuid').set(asAdmin())).status).toBe(400);
    expect((await request(app).get('/api/v1/admin/eval/runs/00000000-0000-4000-8000-000000000000').set(asAdmin())).status).toBe(404);
  });

  it('students get 403 on eval routes', async () => {
    for (const [method, path] of [['get', '/export'], ['get', '/judgments'], ['get', '/runs'], ['post', '/runs'], ['put', '/judgments']] as const) {
      const res = await request(app)[method](`/api/v1/admin/eval${path}`).set(asStudent()).send({});
      expect(res.status).toBe(403);
    }
    expect((await request(app).get('/api/v1/admin/eval/export')).status).toBe(401);
  });
});
