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
});
