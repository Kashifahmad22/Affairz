import bcrypt from 'bcryptjs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { prisma } from './lib/prisma';
import { app } from './server';

const suffix = `bulk-${Date.now()}`;
const password = 'bulk-password-123';
let adminId = '';
let adminToken = '';
let studentToken = '';
let subjectId = '';
const asAdmin = () => ({ Authorization: `Bearer ${adminToken}` });
const asStudent = () => ({ Authorization: `Bearer ${studentToken}` });

const item = (n: number, extra: Record<string, unknown> = {}) => ({
  questionNumber: n, questionEn: `Synthetic bulk question ${n} ${suffix}`, format: 'SINGLE_CORRECT', extractionMethod: 'MANUAL', extractionConfidence: 1,
  options: [{ label: 'A', textEn: 'Synthetic A' }, { label: 'B', textEn: 'Synthetic B' }], answerLabel: 'A', ...extra,
});
const doc = (items: unknown[], kind = 'PROVISIONAL') => ({
  formatVersion: 1, kind: 'PYQ', toolVersion: 'synthetic-0',
  file: { name: `synthetic-${suffix}.pdf`, sha256: 'b'.repeat(64) },
  paper: { year: 2091, stage: 'PRELIMS', paperCode: `SYN-${suffix}`, heldOn: '2091-01-01', answerKeyKind: kind },
  items,
});
const stage = async (items: unknown[], kind?: string) => (await request(app).post('/api/v1/admin/imports').set(asAdmin()).send(doc(items, kind))).body.data.batch.id as string;

describe('bulk approve a batch', () => {
  beforeAll(async () => {
    subjectId = (await prisma.subject.create({ data: { nameEn: `Synthetic Bulk Subject ${suffix}` } })).id;
    const passwordHash = await bcrypt.hash(password, 4);
    adminId = (await prisma.user.create({ data: { email: `admin-${suffix}@example.com`, name: 'Bulk Admin', passwordHash, role: 'ADMIN' } })).id;
    await prisma.user.create({ data: { email: `student-${suffix}@example.com`, name: 'Bulk Student', passwordHash } });
    adminToken = (await request(app).post('/api/v1/auth/login').send({ email: `admin-${suffix}@example.com`, password })).body.data.token;
    studentToken = (await request(app).post('/api/v1/auth/login').send({ email: `student-${suffix}@example.com`, password })).body.data.token;
  });
  afterAll(async () => {
    await prisma.importBatch.deleteMany({ where: { createdById: adminId } });
    await prisma.pYQQuestion.deleteMany({ where: { paper: { paperName: { contains: suffix } } } });
    await prisma.pYQPaper.deleteMany({ where: { paperName: { contains: suffix } } });
    await prisma.subject.deleteMany({ where: { id: subjectId } });
    await prisma.user.deleteMany({ where: { email: { endsWith: `${suffix}@example.com` } } });
    await prisma.$disconnect();
  });

  it('approves clean items as drafts and skips flagged ones with a reason', async () => {
    const id = await stage([item(1), item(2, { extractionConfidence: 0.5 }), item(3, { answerLabel: undefined }), item(4)]);
    const response = await request(app).post(`/api/v1/admin/imports/${id}/approve-all`).set(asAdmin()).send({ subjectId });
    expect(response.status).toBe(200);
    expect(response.body.data.approved).toBe(2);
    expect(response.body.data.skipped.map((s: { questionNumber: number }) => s.questionNumber).sort()).toEqual([2, 3]);
    expect(response.body.data.skipped.every((s: { reason: string }) => s.reason.length > 0)).toBe(true);
    const questions = await prisma.pYQQuestion.findMany({ where: { paper: { paperName: { contains: suffix } } } });
    expect(questions.every((q) => q.publicationStatus === 'DRAFT')).toBe(true);
    const items = await prisma.importItem.findMany({ where: { batchId: id } });
    expect(items.filter((i) => i.status === 'APPROVED')).toHaveLength(2);
    expect(items.filter((i) => i.status === 'PENDING')).toHaveLength(2);
  });

  it('allows a missing answer when the paper has no answer key', async () => {
    const id = await stage([item(1, { questionEn: `No key question ${suffix}`, answerLabel: undefined })], 'NONE');
    const response = await request(app).post(`/api/v1/admin/imports/${id}/approve-all`).set(asAdmin()).send({ subjectId });
    expect(response.body.data.approved).toBe(1);
  });

  it('requires a subject, admin access and a real batch', async () => {
    const id = await stage([item(9, { questionEn: `Auth question ${suffix}` })]);
    expect((await request(app).post(`/api/v1/admin/imports/${id}/approve-all`).set(asAdmin()).send({})).status).toBe(400);
    expect((await request(app).post(`/api/v1/admin/imports/${id}/approve-all`).set(asStudent()).send({ subjectId })).status).toBe(403);
    expect((await request(app).post('/api/v1/admin/imports/00000000-0000-4000-8000-000000000000/approve-all').set(asAdmin()).send({ subjectId })).status).toBe(404);
  });

  it('is safe to run twice (nothing pending the second time)', async () => {
    const id = await stage([item(1, { questionEn: `Twice question ${suffix}` })]);
    await request(app).post(`/api/v1/admin/imports/${id}/approve-all`).set(asAdmin()).send({ subjectId });
    const again = await request(app).post(`/api/v1/admin/imports/${id}/approve-all`).set(asAdmin()).send({ subjectId });
    expect(again.body.data.approved).toBe(0);
  });

  it('suggests a subject per question and approves each under its own suggestion', async () => {
    const id = await stage([
      item(1, { questionEn: `Synthetic: which Mughal emperor was Akbar's son ${suffix}` }),
      item(2, { questionEn: `Synthetic: which article of the Constitution covers the Supreme Court ${suffix}` }),
      item(3, { questionEn: `Synthetic nothing recognisable here ${suffix}` }),
    ]);
    const suggestions = await request(app).get(`/api/v1/admin/imports/${id}/suggestions`).set(asAdmin());
    expect(suggestions.status).toBe(200);
    const names = Object.values(suggestions.body.data as Record<string, { subjectName: string }>).map((entry) => entry.subjectName).sort();
    expect(names).toEqual(['History', 'Indian Polity & Governance']);
    const response = await request(app).post(`/api/v1/admin/imports/${id}/approve-all`).set(asAdmin()).send({ useSuggestions: true });
    expect(response.status).toBe(200);
    expect(response.body.data.approved).toBe(2);
    expect(response.body.data.skipped).toHaveLength(1);
    expect(response.body.data.skipped[0].reason).toMatch(/subject/i);
    const rows = await prisma.pYQQuestion.findMany({ where: { questionEn: { contains: suffix } }, include: { subject: true }, orderBy: { questionNumber: 'asc' } });
    const bySubject = rows.filter((row) => /Mughal|article of the Constitution/.test(row.questionEn ?? '')).map((row) => row.subject?.nameEn).sort();
    expect(bySubject).toEqual(['History', 'Indian Polity & Governance']);
  });

  it('needs either a subject or suggestions', async () => {
    const id = await stage([item(1, { questionEn: `Needs choice ${suffix}` })]);
    expect((await request(app).post(`/api/v1/admin/imports/${id}/approve-all`).set(asAdmin()).send({})).status).toBe(400);
  });

  it('publishes only approved questions that have an answer, and students then see them', async () => {
    const id = await stage([
      item(1, { questionEn: `Publishable one ${suffix}` }),
      item(2, { questionEn: `Publishable two ${suffix}` }),
      item(3, { questionEn: `Left pending ${suffix}`, extractionConfidence: 0.5 }),
    ]);
    expect((await request(app).get('/api/v1/pyqs').query({ year: 2091 })).body.data.filter((q: { questionEn: string }) => q.questionEn.includes(suffix))).toHaveLength(0);
    await request(app).post(`/api/v1/admin/imports/${id}/approve-all`).set(asAdmin()).send({ subjectId });
    const published = await request(app).post(`/api/v1/admin/imports/${id}/publish-approved`).set(asAdmin()).send({});
    expect(published.status).toBe(200);
    expect(published.body.data.published).toBe(2);
    const visible = (await request(app).get('/api/v1/pyqs').query({ year: 2091 })).body.data.filter((q: { questionEn: string }) => q.questionEn.includes(suffix));
    expect(visible.map((q: { questionEn: string }) => q.questionEn).sort()).toEqual([`Publishable one ${suffix}`, `Publishable two ${suffix}`]);
    expect(JSON.stringify(visible)).not.toMatch(/correctOptionId|sourceText/);
    expect((await request(app).post(`/api/v1/admin/imports/${id}/publish-approved`).set(asAdmin()).send({})).body.data.published).toBe(0);
  });

  it('keeps publishing admin-only', async () => {
    const id = await stage([item(1, { questionEn: `Admin only ${suffix}` })]);
    expect((await request(app).post(`/api/v1/admin/imports/${id}/publish-approved`).set(asStudent()).send({})).status).toBe(403);
  });
  it('takes each question\'s subject from the tag file, applies the tags, and refuses a tag file for another paper', async () => {
    const id = await stage([item(21), item(22), item(23)]);
    const tag = (n: number, subject?: string) => ({ questionNumber: n, format: 'MULTIPLE_STATEMENTS', ...(subject ? { subject } : {}), currentAffairsLevel: 1, caType: 'SCHEME_OR_POLICY' });
    const meta = { year: 2091, stage: 'PRELIMS', paperCode: `SYN-${suffix}` };
    const wrong = await request(app).post(`/api/v1/admin/imports/${id}/approve-all`).set(asAdmin()).send({ tags: { meta: { ...meta, year: 2090 }, tags: [tag(21, `Synthetic Bulk Subject ${suffix}`)] } });
    expect(wrong.status).toBe(400);
    const both = await request(app).post(`/api/v1/admin/imports/${id}/approve-all`).set(asAdmin()).send({ subjectId, tags: { meta, tags: [tag(21)] } });
    expect(both.status).toBe(400);
    const response = await request(app).post(`/api/v1/admin/imports/${id}/approve-all`).set(asAdmin()).send({ tags: { meta, tags: [tag(21, `Synthetic Bulk Subject ${suffix}`), tag(22, 'No Such Subject'), tag(23)] } });
    expect(response.status).toBe(200);
    expect(response.body.data.approved).toBe(1);
    expect(response.body.data.skipped.map((row: { questionNumber: number }) => row.questionNumber).sort()).toEqual([22, 23]);
    expect(response.body.data.tagged).toMatchObject({ applied: 1 });
    const row = await prisma.pYQQuestion.findFirstOrThrow({ where: { questionNumber: 21, paper: { paperCode: `SYN-${suffix}` } } });
    expect(row).toMatchObject({ subjectId, format: 'MULTIPLE_STATEMENTS', currentAffairsLevel: 1, tagMethod: 'AI-draft', publicationStatus: 'DRAFT' });
  });
});
