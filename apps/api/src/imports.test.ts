import bcrypt from 'bcryptjs';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { prisma } from './lib/prisma';
import { app } from './server';
import { contentHash } from './modules/imports/contentHash';
import { importJsonSchema } from './modules/imports/format';

const suffix = `imports-${Date.now()}`;
const password = 'imports-password-123';
let adminId = '';
let studentId = '';
let adminToken = '';
let studentToken = '';
let examinationId = '';
const sourceName = `Synthetic Source ${suffix}`;
const asAdmin = () => ({ Authorization: `Bearer ${adminToken}` });
const asStudent = () => ({ Authorization: `Bearer ${studentToken}` });

const pyqDoc = (items: unknown[]) => ({
  formatVersion: 1, kind: 'PYQ', toolVersion: 'synthetic-0',
  file: { name: `synthetic-${suffix}.pdf`, sha256: 'a'.repeat(64) },
  paper: { year: 2090, stage: 'PRELIMS', paperCode: `SYN-${suffix}`, heldOn: '2090-01-01', answerKeyKind: 'NONE' },
  items,
});
const pyqItem = (extra: Record<string, unknown> = {}) => ({
  questionNumber: 1, questionEn: `Synthetic question ${suffix}`, format: 'SINGLE_CORRECT', extractionMethod: 'MANUAL',
  options: [{ label: 'A', textEn: 'Synthetic A' }, { label: 'B', textEn: 'Synthetic B' }], answerLabel: 'A', ...extra,
});

describe('import format and staging', () => {
  beforeAll(async () => {
    examinationId = (await prisma.examination.findUniqueOrThrow({ where: { code: 'UPPCS' } })).id;
    const passwordHash = await bcrypt.hash(password, 4);
    adminId = (await prisma.user.create({ data: { email: `admin-${suffix}@example.com`, name: 'Imports Admin', passwordHash, role: 'ADMIN' } })).id;
    studentId = (await prisma.user.create({ data: { email: `student-${suffix}@example.com`, name: 'Imports Student', passwordHash } })).id;
    adminToken = (await request(app).post('/api/v1/auth/login').send({ email: `admin-${suffix}@example.com`, password })).body.data.token;
    studentToken = (await request(app).post('/api/v1/auth/login').send({ email: `student-${suffix}@example.com`, password })).body.data.token;
    await prisma.source.create({ data: { name: sourceName, kind: 'NEWSPAPER_EDITORIAL' } });
  });

  afterAll(async () => {
    await prisma.importBatch.deleteMany({ where: { createdById: adminId } });
    await prisma.pYQQuestion.deleteMany({ where: { paper: { paperName: { contains: suffix } } } });
    await prisma.pYQPaper.deleteMany({ where: { paperName: { contains: suffix } } });
    await prisma.source.deleteMany({ where: { name: { endsWith: suffix } } });
    await prisma.user.deleteMany({ where: { id: { in: [adminId, studentId] } } });
    await prisma.$disconnect();
  });

  it('stages a PYQ document as pending items', async () => {
    const response = await request(app).post('/api/v1/admin/imports').set(asAdmin()).send(pyqDoc([pyqItem(), pyqItem({ questionNumber: 2, questionEn: `Synthetic second ${suffix}` })]));
    expect(response.status).toBe(201);
    expect(response.body.data.batch.itemCount).toBe(2);
    expect(response.body.data.flaggedDuplicates).toBe(0);
    const items = await request(app).get(`/api/v1/admin/imports/${response.body.data.batch.id}/items?status=PENDING`).set(asAdmin());
    expect(items.status).toBe(200);
    expect(items.body.data.map((item: { position: number }) => item.position)).toEqual([0, 1]);
    const list = await request(app).get('/api/v1/admin/imports').set(asAdmin());
    expect(list.body.data.find((batch: { id: string }) => batch.id === response.body.data.batch.id).counts.PENDING).toBe(2);
    expect((await request(app).get('/api/v1/admin/imports').set(asStudent())).status).toBe(403);
  });

  it('rejects an answer label that is not an option', async () => {
    const response = await request(app).post('/api/v1/admin/imports').set(asAdmin()).send(pyqDoc([pyqItem({ answerLabel: 'Z' })]));
    expect(response.status).toBe(400);
    expect(response.body.error.issues.map((issue: { path: unknown[] }) => issue.path)).toContainEqual(['items', 0, 'answerLabel']);
  });

  it('rejects a Mains item with options', async () => {
    const response = await request(app).post('/api/v1/admin/imports').set(asAdmin()).send(pyqDoc([pyqItem({ format: 'DESCRIPTIVE', answerLabel: undefined })]));
    expect(response.status).toBe(400);
    expect(response.body.error.issues.map((issue: { path: unknown[] }) => issue.path)).toContainEqual(['items', 0, 'options']);
  });

  it('rejects an article import for an unknown source', async () => {
    const article = { headlineEn: `Synthetic headline ${suffix}`, summaryEn: 's', contentEn: 'c', contentKind: 'EDITORIAL', originalUrl: 'https://example.com/a', publishedAt: '2090-01-01T00:00:00Z', retrievedAt: '2090-01-02T00:00:00Z', aiDrafted: false };
    const response = await request(app).post('/api/v1/admin/imports').set(asAdmin()).send({ formatVersion: 1, kind: 'ARTICLE', source: { name: `Nope ${suffix}` }, items: [article] });
    expect(response.status).toBe(400);
    expect(response.body.error.message).toBe(`Unknown source "Nope ${suffix}"`);
    const ok = await request(app).post('/api/v1/admin/imports').set(asAdmin()).send({ formatVersion: 1, kind: 'ARTICLE', source: { name: sourceName.toUpperCase() }, items: [article] });
    expect(ok.status).toBe(201);
  });

  it('flags an item whose text matches an existing question', async () => {
    const text = `Synthetic duplicate question ${suffix}`;
    const paper = await prisma.pYQPaper.create({ data: { examinationId, year: 2091, paperName: `Synthetic Paper ${suffix}` } });
    const existing = await prisma.pYQQuestion.create({ data: { paperId: paper.id, questionEn: text, contentHash: contentHash(text) } });
    const response = await request(app).post('/api/v1/admin/imports').set(asAdmin()).send(pyqDoc([pyqItem({ questionEn: `7. ${text.toUpperCase()}?` })]));
    expect(response.status).toBe(201);
    expect(response.body.data.flaggedDuplicates).toBe(1);
    const items = await request(app).get(`/api/v1/admin/imports/${response.body.data.batch.id}/items`).set(asAdmin());
    expect(items.body.data[0].duplicateOfQuestionId).toBe(existing.id);
    expect(items.body.data[0].status).toBe('PENDING');
  });

  it('contentHash ignores numbering, case and punctuation', () => {
    expect(contentHash('12. What is X?')).toBe(contentHash('what is x'));
  });

  it('accepts a body larger than 1 MB on the imports route', async () => {
    const response = await request(app).post('/api/v1/admin/imports').set(asAdmin()).send(pyqDoc([pyqItem({ questionEn: `Synthetic big ${suffix} ${'x '.repeat(600_000)}` })]));
    expect(response.status).toBe(201);
  });

  it('maps a foreign-key violation to 400', async () => {
    const response = await request(app).post('/api/v1/admin/pyqs').set(asAdmin()).send({ examinationId: '00000000-0000-4000-8000-000000000000', year: 2092, paperName: `Synthetic FK ${suffix}`, questionEn: 'Synthetic', options: [{ label: 'A', textEn: 'a' }, { label: 'B', textEn: 'b' }] });
    expect(response.status).toBe(400);
    expect(response.body.error.message).toBe('Referenced record does not exist');
  });

  it('committed JSON Schema matches the Zod schema', () => {
    const generated = importJsonSchema();
    const committed = JSON.parse(readFileSync(join(__dirname, '../../../docs/import-format-v1.schema.json'), 'utf8'));
    expect(committed).toEqual(generated);
  });
});
