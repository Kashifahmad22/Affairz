import bcrypt from 'bcryptjs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { prisma } from './lib/prisma';
import { app } from './server';

/** Every admin change leaves exactly one audit row naming who did it, with ids and field names only, never the text that was typed. */
const suffix = `aw-${Date.now()}`;
const password = 'audit-writes-123';
let token = ''; let adminId = ''; let paperId = ''; let questionId = ''; let articleId = ''; let examId = '';
const auth = () => ({ Authorization: `Bearer ${token}` });
const rowsFor = (entityId: string) => prisma.auditLog.findMany({ where: { entityId }, orderBy: { at: 'asc' } });
const lastFor = async (entityId: string) => { const rows = await rowsFor(entityId); return rows[rows.length - 1]; };
const lastAction = async (action: string) => (await prisma.auditLog.findMany({ where: { actorId: adminId, action }, orderBy: { at: 'desc' }, take: 1 }))[0];
const sentences = (value: unknown) => JSON.stringify(value);

describe('admin changes are audited', () => {
  beforeAll(async () => {
    adminId = (await prisma.user.create({ data: { email: `adm-${suffix}@example.com`, name: 'Audit Writer', passwordHash: await bcrypt.hash(password, 4), role: 'ADMIN' } })).id;
    token = (await request(app).post('/api/v1/auth/login').send({ email: `adm-${suffix}@example.com`, password })).body.data.token;
    examId = (await prisma.examination.findUniqueOrThrow({ where: { code: 'UPPCS' } })).id;
    paperId = (await prisma.pYQPaper.create({ data: { examinationId: examId, year: 2094, paperName: `Audit paper ${suffix}` } })).id;
    questionId = (await prisma.pYQQuestion.create({ data: { paperId, questionEn: `Audit question ${suffix}` } })).id;
    articleId = (await prisma.currentAffair.create({ data: { headlineEn: `Audit article ${suffix}`, summaryEn: 's', contentEn: 'c', sourceName: 'Audit test', publishedAt: new Date() } })).id;
  });
  afterAll(async () => {
    await prisma.auditLog.deleteMany({ where: { actorId: adminId } });
    await prisma.currentAffair.deleteMany({ where: { headlineEn: { startsWith: `Audit news ${suffix}` } } });
    await prisma.pYQQuestion.deleteMany({ where: { paperId: { in: await prisma.pYQPaper.findMany({ where: { paperName: { startsWith: `Audit made ${suffix}` } }, select: { id: true } }).then((p) => p.map((x) => x.id)) } } });
    await prisma.pYQPaper.deleteMany({ where: { paperName: { startsWith: `Audit made ${suffix}` } } });
    await prisma.evalRun.deleteMany({ where: { method: `audit-${suffix}` } });
    await prisma.newsPYQMapping.deleteMany({ where: { currentAffairId: articleId } });
    await prisma.evalJudgment.deleteMany({ where: { currentAffairId: articleId } });
    await prisma.currentAffair.deleteMany({ where: { id: articleId } });
    await prisma.pYQQuestion.deleteMany({ where: { paperId } });
    await prisma.pYQPaper.deleteMany({ where: { id: paperId } });
    await prisma.topic.deleteMany({ where: { nameEn: { startsWith: `Audit topic ${suffix}` } } });
    await prisma.subject.deleteMany({ where: { nameEn: { startsWith: `Audit subject ${suffix}` } } });
    await prisma.source.deleteMany({ where: { name: { startsWith: `Audit source ${suffix}` } } });
    await prisma.user.deleteMany({ where: { id: adminId } });
    await prisma.$disconnect();
  });

  describe('sources', () => {
    it('records create and update with the fields that changed, not their values', async () => {
      const created = await request(app).post('/api/v1/admin/sources').set(auth()).send({ name: `Audit source ${suffix} one`, kind: 'OTHER' });
      expect(created.status).toBe(201);
      const id = created.body.data.id as string;
      expect(await lastFor(id)).toMatchObject({ actorId: adminId, action: 'source.create', entityType: 'source' });
      const updated = await request(app).patch(`/api/v1/admin/sources/${id}`).set(auth()).send({ active: false, name: `Audit source ${suffix} renamed` });
      expect(updated.status).toBe(200);
      const row = await lastFor(id);
      expect(row).toMatchObject({ actorId: adminId, action: 'source.update', entityType: 'source' });
      expect(row!.metadata).toEqual({ fields: ['active', 'name'] });
      expect(sentences(row)).not.toContain('renamed');
    });
    it('records nothing when the change is refused', async () => {
      const before = await prisma.auditLog.count({ where: { actorId: adminId } });
      expect((await request(app).post('/api/v1/admin/sources').set(auth()).send({ name: '', kind: 'OTHER' })).status).toBe(400);
      expect(await prisma.auditLog.count({ where: { actorId: adminId } })).toBe(before);
    });
  });

  describe('subjects and topics', () => {
    it('records each create and update', async () => {
      const subject = await request(app).post('/api/v1/admin/subjects').set(auth()).send({ nameEn: `Audit subject ${suffix}`, examinationIds: [examId] });
      const sid = subject.body.data.id as string;
      expect(await lastFor(sid)).toMatchObject({ actorId: adminId, action: 'subject.create', entityType: 'subject' });
      await request(app).patch(`/api/v1/admin/subjects/${sid}`).set(auth()).send({ nameEn: `Audit subject ${suffix} b`, examinationIds: [] });
      expect((await lastFor(sid))!.metadata).toEqual({ fields: ['examinationIds', 'nameEn'] });
      const topic = await request(app).post('/api/v1/admin/topics').set(auth()).send({ subjectId: sid, nameEn: `Audit topic ${suffix}` });
      const tid = topic.body.data.id as string;
      expect(await lastFor(tid)).toMatchObject({ action: 'topic.create', entityType: 'topic', metadata: { subjectId: sid } });
      await request(app).patch(`/api/v1/admin/topics/${tid}`).set(auth()).send({ nameEn: `Audit topic ${suffix} b` });
      expect(await lastFor(tid)).toMatchObject({ action: 'topic.update', metadata: { fields: ['nameEn'] } });
    });
  });

  describe('news-to-PYQ mappings', () => {
    it('records create, update and delete with both ids', async () => {
      const base = `/api/v1/admin/news/${articleId}/mappings`;
      const made = await request(app).post(base).set(auth()).send({ pyqQuestionId: questionId, examinationId: examId, relevanceNote: 'a note a person wrote', relevanceStrength: 'HIGH' });
      expect(made.status).toBe(201);
      const created = await lastFor(articleId);
      expect(created).toMatchObject({ actorId: adminId, action: 'mapping.create', entityType: 'mapping', metadata: { pyqQuestionId: questionId, relevanceStrength: 'HIGH' } });
      expect(sentences(created)).not.toContain('a note a person wrote');
      await request(app).patch(`${base}/${questionId}`).set(auth()).send({ relevanceStrength: 'LOW' });
      expect(await lastFor(articleId)).toMatchObject({ action: 'mapping.update', metadata: { pyqQuestionId: questionId, fields: ['relevanceStrength'] } });
      expect((await request(app).delete(`${base}/${questionId}`).set(auth())).status).toBe(204);
      expect(await lastFor(articleId)).toMatchObject({ action: 'mapping.delete', metadata: { pyqQuestionId: questionId } });
    });
  });

  describe('articles', () => {
    const body = (name: string) => ({ headlineEn: `Audit news ${suffix} ${name}`, summaryEn: 'a summary', contentEn: 'the content', sourceName: 'Audit test', publishedAt: '2090-01-01' });
    it('records create, update, verify, publish and archive by id, with no article text', async () => {
      const made = await request(app).post('/api/v1/admin/news').set(auth()).send(body('one'));
      expect(made.status).toBe(201);
      const id = made.body.data.id as string;
      expect(await lastFor(id)).toMatchObject({ actorId: adminId, action: 'news.create', entityType: 'news' });
      await request(app).patch(`/api/v1/admin/news/${id}`).set(auth()).send({ summaryEn: 'changed words' });
      expect(await lastFor(id)).toMatchObject({ action: 'news.update', metadata: { fields: ['summaryEn'] } });
      await request(app).post(`/api/v1/admin/news/${id}/verify`).set(auth());
      expect((await lastFor(id))!.action).toBe('news.verify');
      await request(app).post(`/api/v1/admin/news/${id}/publish`).set(auth());
      expect((await lastFor(id))!.action).toBe('news.publish');
      expect((await request(app).delete(`/api/v1/admin/news/${id}`).set(auth())).status).toBe(204);
      expect((await lastFor(id))!.action).toBe('news.archive');
      const text = sentences(await rowsFor(id));
      expect(text).not.toContain('changed words'); expect(text).not.toContain('Audit news');
    });
  });

  describe('practice questions on articles', () => {
    let article = ''; const questions: string[] = [];
    const newQuestion = async (published = false) => (await prisma.newsPracticeQuestion.create({ data: { currentAffairId: article, format: 'SINGLE_CORRECT', questionEn: `q ${questions.length}`, options: [], correctLabel: 'A', explanationEn: 'e', published } })).id;
    beforeAll(async () => { article = (await request(app).post('/api/v1/admin/news').set(auth()).send({ headlineEn: `Audit news ${suffix} drafts`, summaryEn: 's', contentEn: 'c', sourceName: 'Audit test', publishedAt: '2090-01-01' })).body.data.id; });
    it('records a draft upload as counts only', async () => {
      const res = await request(app).post('/api/v1/admin/news/question-drafts').set(auth()).send({ kind: 'ARTICLE_QUESTIONS', items: [{ headlineEn: `Audit news ${suffix} drafts`, practiceQuestions: [{ format: 'SINGLE_CORRECT', questionEn: 'Which one is right here?', options: [{ label: 'A', textEn: 'first' }, { label: 'B', textEn: 'second' }], correctLabel: 'A', explanationEn: 'because' }] }] });
      expect(res.status).toBe(201);
      const row = await lastAction('news.questions.draft');
      expect(row).toMatchObject({ entityType: 'news', metadata: { added: 1, duplicates: 0, unmatchedCount: 0 } });
      expect(sentences(row)).not.toContain('Which one');
    });
    it('records publish and discard of drafts with a count', async () => {
      const [a, b] = [await newQuestion(), await newQuestion()];
      await request(app).post('/api/v1/admin/news/question-drafts/publish').set(auth()).send({ ids: [a] });
      expect(await lastAction('news.questions.publish')).toMatchObject({ metadata: { count: 1, ids: [a] } });
      await request(app).post('/api/v1/admin/news/question-drafts/discard').set(auth()).send({ ids: [b] });
      expect(await lastAction('news.questions.discard')).toMatchObject({ metadata: { count: 1, ids: [b] } });
    });
    it('records a single and a bulk delete', async () => {
      const [a, b, c] = [await newQuestion(true), await newQuestion(true), await newQuestion(true)];
      expect((await request(app).delete(`/api/v1/admin/news/practice-questions/${a}`).set(auth())).status).toBe(204);
      expect(await lastFor(a)).toMatchObject({ action: 'news.question.delete', entityType: 'news-question', metadata: { articleId: article } });
      await request(app).post('/api/v1/admin/news/practice-questions/bulk-delete').set(auth()).send({ ids: [b, c] });
      expect(await lastAction('news.questions.delete')).toMatchObject({ metadata: { count: 2, ids: [b, c] } });
    });
    it('records nothing when nothing matched', async () => {
      const before = await prisma.auditLog.count({ where: { actorId: adminId, action: 'news.questions.publish' } });
      await request(app).post('/api/v1/admin/news/question-drafts/publish').set(auth()).send({ ids: ['00000000-0000-4000-8000-000000000000'] });
      expect(await prisma.auditLog.count({ where: { actorId: adminId, action: 'news.questions.publish' } })).toBe(before);
    });
  });

  describe('PYQ questions', () => {
    it('records create, update, verify, publish and archive, without question text', async () => {
      const made = await request(app).post('/api/v1/admin/pyqs').set(auth()).send({ examinationId: examId, year: 2095, paperName: `Audit made ${suffix}`, questionEn: 'A PYQ question body', options: [{ label: 'A', textEn: 'one' }, { label: 'B', textEn: 'two' }], correctLabel: 'A' });
      expect(made.status, JSON.stringify(made.body)).toBe(201);
      const id = made.body.data.id as string;
      expect(await lastFor(id)).toMatchObject({ actorId: adminId, action: 'pyq.create', entityType: 'pyq' });
      await request(app).patch(`/api/v1/admin/pyqs/${id}`).set(auth()).send({ explanationEn: 'new explanation' });
      expect(await lastFor(id)).toMatchObject({ action: 'pyq.update', metadata: { fields: ['explanationEn'] } });
      await request(app).post(`/api/v1/admin/pyqs/${id}/verify`).set(auth());
      expect((await lastFor(id))!.action).toBe('pyq.verify');
      await request(app).post(`/api/v1/admin/pyqs/${id}/publish`).set(auth());
      expect((await lastFor(id))!.action).toBe('pyq.publish');
      expect((await request(app).delete(`/api/v1/admin/pyqs/${id}`).set(auth())).status).toBe(204);
      expect((await lastFor(id))!.action).toBe('pyq.archive');
      const text = sentences(await rowsFor(id));
      expect(text).not.toContain('A PYQ question body'); expect(text).not.toContain('new explanation');
    });
    it('records nothing for a refused publish', async () => {
      const made = await request(app).post('/api/v1/admin/pyqs').set(auth()).send({ examinationId: examId, year: 2095, paperName: `Audit made ${suffix}`, questionEn: 'No key yet', options: [{ label: 'A', textEn: 'one' }, { label: 'B', textEn: 'two' }] });
      const id = made.body.data.id as string; const before = (await rowsFor(id)).length;
      expect((await request(app).post(`/api/v1/admin/pyqs/${id}/publish`).set(auth())).status).toBe(409);
      expect((await rowsFor(id)).length).toBe(before);
    });
  });

  describe('evaluation', () => {
    it('records a judgment with its label and whether a mapping was removed, not the note', async () => {
      const res = await request(app).put('/api/v1/admin/eval/judgments').set(auth()).send({ currentAffairId: articleId, pyqQuestionId: questionId, label: 'NOT_RELATED', note: 'a private judging note' });
      expect(res.status).toBe(200);
      const row = await lastAction('eval.judgment.save');
      expect(row).toMatchObject({ entityType: 'eval-judgment', entityId: articleId, metadata: { pyqQuestionId: questionId, label: 'NOT_RELATED' } });
      expect(sentences(row)).not.toContain('private judging note');
    });
    it('records an evaluation run by id and kind', async () => {
      const res = await request(app).post('/api/v1/admin/eval/runs').set(auth()).send({ kind: 'LINKING', method: `audit-${suffix}`, params: {}, datasetSummary: {}, metrics: {}, misses: [] });
      expect(res.status, JSON.stringify(res.body)).toBe(201);
      expect(await lastFor(res.body.data.id)).toMatchObject({ action: 'eval.run.create', entityType: 'eval-run', metadata: { kind: 'LINKING', misses: 0 } });
    });
  });
});
