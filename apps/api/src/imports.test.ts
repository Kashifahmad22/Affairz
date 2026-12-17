import bcrypt from 'bcryptjs';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { prisma } from './lib/prisma';
import { app } from './server';
import { approveItem } from './modules/imports/approve';
import { contentHash } from './modules/imports/contentHash';
import { importJsonSchema } from './modules/imports/format';

const suffix = `imports-${Date.now()}`;
const password = 'imports-password-123';
let adminId = '';
let studentId = '';
let adminToken = '';
let studentToken = '';
let examinationId = '';
let subjectId = '';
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
    subjectId = (await prisma.subject.create({ data: { nameEn: `Synthetic Subject ${suffix}` } })).id;
    const passwordHash = await bcrypt.hash(password, 4);
    adminId = (await prisma.user.create({ data: { email: `admin-${suffix}@example.com`, name: 'Imports Admin', passwordHash, role: 'ADMIN' } })).id;
    studentId = (await prisma.user.create({ data: { email: `student-${suffix}@example.com`, name: 'Imports Student', passwordHash } })).id;
    adminToken = (await request(app).post('/api/v1/auth/login').send({ email: `admin-${suffix}@example.com`, password })).body.data.token;
    studentToken = (await request(app).post('/api/v1/auth/login').send({ email: `student-${suffix}@example.com`, password })).body.data.token;
    await prisma.source.create({ data: { name: sourceName, kind: 'NEWSPAPER_EDITORIAL' } });
  });

  afterAll(async () => {
    await prisma.currentAffair.deleteMany({ where: { source: { name: { endsWith: suffix } } } });
    await prisma.importBatch.deleteMany({ where: { createdById: adminId } });
    await prisma.pYQQuestion.deleteMany({ where: { paper: { paperName: { contains: suffix } } } });
    await prisma.pYQPaper.deleteMany({ where: { paperName: { contains: suffix } } });
    await prisma.source.deleteMany({ where: { name: { endsWith: suffix } } });
    await prisma.subject.deleteMany({ where: { id: subjectId } });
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

  it('stages and approves a PYQ paper whose key kind is UNOFFICIAL, and rejects unknown kinds', async () => {
    const doc = pyqDoc([pyqItem()]);
    const unofficial = { ...doc, paper: { ...doc.paper, paperCode: `SYN-UNOFF-${suffix}`, answerKeyKind: 'UNOFFICIAL', answerKeySha256: 'b'.repeat(64) } };
    const staged = await request(app).post('/api/v1/admin/imports').set(asAdmin()).send(unofficial);
    expect(staged.status).toBe(201);
    const [item] = (await request(app).get(`/api/v1/admin/imports/${staged.body.data.batch.id}/items?status=PENDING`).set(asAdmin())).body.data;
    const approved = await request(app).post(`/api/v1/admin/imports/items/${item.id}/approve`).set(asAdmin()).send({ subjectId });
    expect(approved.status).toBe(200);
    const paper = await prisma.pYQPaper.findFirstOrThrow({ where: { paperName: { contains: `SYN-UNOFF-${suffix}` } } });
    expect(paper.answerKeyKind).toBe('UNOFFICIAL');
    const unknown = await request(app).post('/api/v1/admin/imports').set(asAdmin()).send({ ...doc, paper: { ...doc.paper, answerKeyKind: 'GUESSED' } });
    expect(unknown.status).toBe(400);
    expect(unknown.body.error.issues.map((issue: { path: unknown[] }) => issue.path)).toContainEqual(['paper', 'answerKeyKind']);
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

  it('rejects an article import whose originalUrl is not http(s)', async () => {
    const article = { headlineEn: `Synthetic headline ${suffix}`, summaryEn: 's', contentEn: 'c', contentKind: 'EDITORIAL', originalUrl: 'javascript:alert(1)', publishedAt: '2090-01-01T00:00:00Z', retrievedAt: '2090-01-02T00:00:00Z', aiDrafted: false };
    const response = await request(app).post('/api/v1/admin/imports').set(asAdmin()).send({ formatVersion: 1, kind: 'ARTICLE', source: { name: sourceName }, items: [article] });
    expect(response.status).toBe(400);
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

  it('rejects an impossible calendar date in the paper', async () => {
    const doc = pyqDoc([pyqItem()]) as { paper: Record<string, unknown> };
    doc.paper.heldOn = '2090-13-45';
    const response = await request(app).post('/api/v1/admin/imports').set(asAdmin()).send(doc);
    expect(response.status).toBe(400);
    expect(response.body.error.issues.map((issue: { path: unknown[] }) => issue.path)).toContainEqual(['paper', 'heldOn']);
  });

  it('hashes the Hindi text when the English text is blank', async () => {
    const hindi = `Synthetic हिंदी प्रश्न ${suffix}`;
    const paper = await prisma.pYQPaper.create({ data: { examinationId, year: 2093, paperName: `Synthetic Hindi Paper ${suffix}` } });
    const existing = await prisma.pYQQuestion.create({ data: { paperId: paper.id, questionEn: hindi, contentHash: contentHash(hindi) } });
    const response = await request(app).post('/api/v1/admin/imports').set(asAdmin()).send(pyqDoc([pyqItem({ questionEn: '   ', questionHi: hindi })]));
    expect(response.status).toBe(201);
    const items = await request(app).get(`/api/v1/admin/imports/${response.body.data.batch.id}/items`).set(asAdmin());
    expect(items.body.data[0].duplicateOfQuestionId).toBe(existing.id);
  });

  const stage = async (doc: object) => {
    const response = await request(app).post('/api/v1/admin/imports').set(asAdmin()).send(doc);
    expect(response.status).toBe(201);
    const items = await request(app).get(`/api/v1/admin/imports/${response.body.data.batch.id}/items`).set(asAdmin());
    return items.body.data as { id: string }[];
  };
  const approve = (id: string, body: object = {}) => request(app).post(`/api/v1/admin/imports/items/${id}/approve`).set(asAdmin()).send(body);
  const uniq = () => `${suffix}-${Math.random().toString(36).slice(2, 8)}`;

  it('approving a PYQ item creates a verified draft question with provenance', async () => {
    const tag = uniq();
    const doc = pyqDoc([pyqItem({ questionEn: `Synthetic approve ${tag}`, pageNumber: 4, extractionMethod: 'OCR', extractionConfidence: 0.8, marks: 2, answerLabel: 'B' })]) as { paper: Record<string, unknown> };
    doc.paper.heldOn = '2090-02-03';
    doc.paper.bookletSeries = 'A';
    const [item] = await stage(doc);
    const response = await approve(item.id, { subjectId });
    expect(response.status).toBe(200);
    const question = await prisma.pYQQuestion.findUniqueOrThrow({ where: { id: response.body.data.recordId }, include: { paper: true, correctOption: true, options: true } });
    expect(question.reviewedById).toBe(adminId);
    expect(question.reviewedAt).not.toBeNull();
    expect(question.extractionMethod).toBe('OCR');
    expect(question.pageNumber).toBe(4);
    expect(question.marks).toBe(2);
    expect(question.verificationStatus).toBe('VERIFIED');
    expect(question.publicationStatus).toBe('DRAFT');
    expect(question.correctOption?.label).toBe('B');
    expect(question.options).toHaveLength(2);
    expect(question.contentHash).toBe(contentHash(`Synthetic approve ${tag}`));
    expect(question.sourceDocument).toBe(`synthetic-${suffix}.pdf`);
    expect(question.paper.stage).toBe('PRELIMS');
    expect(question.paper.heldOn?.toISOString().slice(0, 10)).toBe('2090-02-03');
    expect(question.paper.fileSha256).toBe('a'.repeat(64));
    expect(question.paper.paperName).toBe(`Prelims SYN-${suffix}`);
    const stored = await prisma.importItem.findUniqueOrThrow({ where: { id: item.id } });
    expect(stored.status).toBe('APPROVED');
    expect(stored.createdRecordId).toBe(question.id);
    expect(stored.reviewedById).toBe(adminId);
  });

  it('approving twice returns 409 and creates one record (row lock holds the second approval)', async () => {
    const text = `Synthetic double ${uniq()}`;
    const [item] = await stage(pyqDoc([pyqItem({ questionEn: text })]));
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => { release = resolve; });
    let locked: () => void = () => undefined;
    const lockTaken = new Promise<void>((resolve) => { locked = resolve; });
    const holder = prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "ImportItem" WHERE "id" = ${item.id}::uuid FOR UPDATE`;
      locked();
      await held;
    });
    await lockTaken;
    const settled: string[] = [];
    const first = approveItem(item.id, adminId, { subjectId }).then(() => { settled.push('ok'); return 200; }, (error: { statusCode?: number }) => { settled.push('err'); return error.statusCode; });
    const second = approveItem(item.id, adminId, { subjectId }).then(() => { settled.push('ok'); return 200; }, (error: { statusCode?: number }) => { settled.push('err'); return error.statusCode; });
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(settled).toEqual([]);
    release();
    await holder;
    expect([await first, await second].sort()).toEqual([200, 409]);
    expect(await prisma.pYQQuestion.count({ where: { contentHash: contentHash(text) } })).toBe(1);
  });

  it('a failure after the question is created rolls back the paper, question and item', async () => {
    const tag = uniq();
    const doc = pyqDoc([pyqItem({ questionEn: `Synthetic atomic ${tag}` })]) as { paper: Record<string, unknown> };
    doc.paper.paperCode = `SYN-${tag}`;
    const [item] = await stage(doc);
    await expect(approveItem(item.id, adminId, { subjectId }, { afterCreate: () => { throw new Error('Synthetic failure after create'); } })).rejects.toThrow('Synthetic failure after create');
    expect(await prisma.pYQQuestion.count({ where: { contentHash: contentHash(`Synthetic atomic ${tag}`) } })).toBe(0);
    expect(await prisma.pYQPaper.count({ where: { paperName: `Prelims SYN-${tag}` } })).toBe(0);
    expect((await prisma.importItem.findUniqueOrThrow({ where: { id: item.id } })).status).toBe('PENDING');
  });

  it('an early failure (invalid topic FK) rolls back the paper upsert', async () => {
    const tag = uniq();
    const doc = pyqDoc([pyqItem({ questionEn: `Synthetic rollback ${tag}` })]) as { paper: Record<string, unknown> };
    doc.paper.paperCode = `SYN-${tag}`;
    const [item] = await stage(doc);
    const response = await approve(item.id, { subjectId, topicId: '00000000-0000-4000-8000-000000000000' });
    expect(response.status).toBe(400);
    expect(await prisma.pYQQuestion.count({ where: { contentHash: contentHash(`Synthetic rollback ${tag}`) } })).toBe(0);
    expect(await prisma.pYQPaper.count({ where: { paperName: `Prelims SYN-${tag}` } })).toBe(0);
    expect((await prisma.importItem.findUniqueOrThrow({ where: { id: item.id } })).status).toBe('PENDING');
  });

  it('a Hindi-only item cannot be approved until English text is supplied', async () => {
    const tag = uniq();
    const [item] = await stage(pyqDoc([pyqItem({ questionEn: undefined, questionHi: `Synthetic हिंदी ${tag}` })]));
    const blocked = await approve(item.id, { subjectId });
    expect(blocked.status).toBe(400);
    expect(blocked.body.error.message).toBe('English text is required');
    const ok = await approve(item.id, { subjectId, payload: { ...pyqItem({ questionEn: `Synthetic English ${tag}`, questionHi: `Synthetic हिंदी ${tag}` }) } });
    expect(ok.status).toBe(200);
    const question = await prisma.pYQQuestion.findUniqueOrThrow({ where: { id: ok.body.data.recordId }, include: { paper: true } });
    expect(question.questionEn).toBe(`Synthetic English ${tag}`);
    expect(question.paper.stage).toBe('PRELIMS');
    expect(question.originalLanguage).toBe('HI');
  });

  it('an MCQ whose options all have no text cannot be approved, and nothing is written', async () => {
    const tag = uniq();
    const doc = pyqDoc([pyqItem({ questionNumber: 7, questionEn: `Synthetic blank options ${tag}`, options: [{ label: 'A' }, { label: 'B' }, { label: 'C' }, { label: 'D' }], answerLabel: undefined })]) as { paper: Record<string, unknown> };
    doc.paper.paperCode = `SYN-${tag}`;
    const [item] = await stage(doc);
    const blocked = await approve(item.id, { subjectId });
    expect(blocked.status).toBe(400);
    expect(blocked.body.error.message).toBe('Question Q7 has options with no text; edit or reject it');
    expect(await prisma.pYQQuestion.count({ where: { contentHash: contentHash(`Synthetic blank options ${tag}`) } })).toBe(0);
    expect(await prisma.pYQPaper.count({ where: { paperName: `Prelims SYN-${tag}` } })).toBe(0);
    const stored = await prisma.importItem.findUniqueOrThrow({ where: { id: item.id } });
    expect(stored.status).toBe('PENDING');
    // once the reviewer supplies option text the same item approves
    const filled = { ...pyqItem({ questionNumber: 7, questionEn: `Synthetic blank options ${tag}`, answerLabel: undefined, options: [{ label: 'A', textEn: 'Synthetic A' }, { label: 'B' }] }) };
    expect((await approve(item.id, { subjectId, payload: filled })).status).toBe(200);
  });

  it('rejects a Mains paper with a non-descriptive item, naming the item, and stages nothing', async () => {
    const tag = uniq();
    const doc = { ...pyqDoc([pyqItem({ questionEn: `Synthetic mains ok ${tag}`, format: 'DESCRIPTIVE', options: [], answerLabel: undefined }), pyqItem({ questionNumber: 2, questionEn: `Synthetic mains bad ${tag}` })]) } as { paper: Record<string, unknown> };
    doc.paper.stage = 'MAINS';
    doc.paper.paperCode = `SYN-${tag}`;
    const before = await prisma.importBatch.count({ where: { createdById: adminId } });
    const response = await request(app).post('/api/v1/admin/imports').set(asAdmin()).send(doc);
    expect(response.status).toBe(400);
    const issues = response.body.error.issues as { path: unknown[]; message: string }[];
    expect(issues.map((issue) => issue.path)).toContainEqual(['items', 1, 'format']);
    expect(issues.map((issue) => issue.path)).not.toContainEqual(['items', 0, 'format']);
    expect(issues.find((issue) => issue.path.join('.') === 'items.1.format')?.message).toMatch(/Mains/);
    expect(await prisma.importBatch.count({ where: { createdById: adminId } })).toBe(before);
  });

  it('rejects a Prelims paper with a descriptive item', async () => {
    const response = await request(app).post('/api/v1/admin/imports').set(asAdmin()).send(pyqDoc([pyqItem({ format: 'DESCRIPTIVE', options: [], answerLabel: undefined })]));
    expect(response.status).toBe(400);
    expect(response.body.error.issues.map((issue: { path: unknown[] }) => issue.path)).toContainEqual(['items', 0, 'format']);
  });

  it('rejects an unknown examCode at staging, naming the field, and stages nothing', async () => {
    const doc = pyqDoc([pyqItem()]) as { paper: Record<string, unknown> };
    doc.paper.examCode = `NOPE-${suffix}`;
    const before = await prisma.importBatch.count({ where: { createdById: adminId } });
    const response = await request(app).post('/api/v1/admin/imports').set(asAdmin()).send(doc);
    expect(response.status).toBe(400);
    expect(response.body.error.message).toContain('paper.examCode');
    expect(response.body.error.message).toContain(`NOPE-${suffix}`);
    expect(await prisma.importBatch.count({ where: { createdById: adminId } })).toBe(before);
  });

  it('a reviewer cannot turn a Mains item into a multiple-choice question (or the reverse) at approval; nothing is created', async () => {
    const tag = uniq();
    const mainsDoc = pyqDoc([pyqItem({ questionEn: `Synthetic mains edit ${tag}`, format: 'DESCRIPTIVE', options: [], answerLabel: undefined })]) as { paper: Record<string, unknown> };
    mainsDoc.paper.stage = 'MAINS';
    mainsDoc.paper.paperCode = `SYN-${tag}`;
    const [mains] = await stage(mainsDoc);
    const blocked = await approve(mains.id, { subjectId, payload: pyqItem({ questionEn: `Synthetic mains edit ${tag}` }) });
    expect(blocked.status).toBe(400);
    expect(blocked.body.error.message).toMatch(/Mains/);
    expect(await prisma.pYQPaper.count({ where: { paperName: `Mains SYN-${tag}` } })).toBe(0);
    expect(await prisma.pYQQuestion.count({ where: { contentHash: contentHash(`Synthetic mains edit ${tag}`) } })).toBe(0);
    expect((await prisma.importItem.findUniqueOrThrow({ where: { id: mains.id } })).status).toBe('PENDING');

    const prelimsDoc = pyqDoc([pyqItem({ questionEn: `Synthetic prelims edit ${tag}` })]) as { paper: Record<string, unknown> };
    prelimsDoc.paper.paperCode = `SYN-${tag}`;
    const [prelims] = await stage(prelimsDoc);
    const blockedToo = await approve(prelims.id, { subjectId, payload: pyqItem({ questionEn: `Synthetic prelims edit ${tag}`, format: 'DESCRIPTIVE', options: [], answerLabel: undefined }) });
    expect(blockedToo.status).toBe(400);
    expect(blockedToo.body.error.message).toMatch(/Prelims/);
    expect(await prisma.pYQPaper.count({ where: { paperName: `Prelims SYN-${tag}` } })).toBe(0);
    expect(await prisma.pYQQuestion.count({ where: { contentHash: contentHash(`Synthetic prelims edit ${tag}`) } })).toBe(0);
  });

  it('approval requires a subject', async () => {
    const [item] = await stage(pyqDoc([pyqItem({ questionEn: `Synthetic nosubject ${uniq()}` })]));
    const response = await approve(item.id);
    expect(response.status).toBe(400);
    expect(response.body.error.message).toBe('Subject is required');
    expect((await prisma.importItem.findUniqueOrThrow({ where: { id: item.id } })).status).toBe('PENDING');
  });

  it('an article with placeholder text cannot be approved until it is replaced; nothing is written', async () => {
    const tag = uniq();
    const article = { headlineEn: `Synthetic placeholder ${tag}`, summaryEn: 'TODO: write summary', contentEn: 'TODO: write summary', contentKind: 'EDITORIAL', originalUrl: 'https://example.com/p', publishedAt: '2090-01-01T00:00:00Z', retrievedAt: '2090-01-02T00:00:00Z', sourceText: `Synthetic private text ${tag}`, aiDrafted: false };
    const [item] = await stage({ formatVersion: 1, kind: 'ARTICLE', source: { name: sourceName }, items: [article] });
    const blocked = await approve(item.id, { subjectIds: [subjectId] });
    expect(blocked.status).toBe(400);
    expect(blocked.body.error.message).toBe('Article still has placeholder text; write the summary and body or reject it');
    expect(await prisma.currentAffair.count({ where: { headlineEn: article.headlineEn } })).toBe(0);
    expect((await prisma.importItem.findUniqueOrThrow({ where: { id: item.id } })).status).toBe('PENDING');
    const fixed = { ...article, summaryEn: 'Synthetic written summary', contentEn: 'Synthetic written body' };
    expect((await approve(item.id, { subjectIds: [subjectId], payload: fixed })).status).toBe(200);
  });

  it('stores the kind and likely question styles of an article and rejects unknown ones', async () => {
    const base = { headlineEn: `Synthetic pattern ${uniq()}`, summaryEn: 's', contentEn: 'c', contentKind: 'EXPLAINER', originalUrl: 'https://example.com/m', publishedAt: '2090-01-01T00:00:00Z', retrievedAt: '2090-01-02T00:00:00Z', aiDrafted: true };
    const bad = await request(app).post('/api/v1/admin/imports').set(asAdmin()).send({ formatVersion: 1, kind: 'ARTICLE', source: { name: sourceName }, items: [{ ...base, likelyFormats: ['ESSAY'] }] });
    expect(bad.status).toBe(400);
    const [item] = await stage({ formatVersion: 1, kind: 'ARTICLE', source: { name: sourceName }, items: [{ ...base, caType: 'SCHEME_OR_POLICY', likelyFormats: ['MULTIPLE_STATEMENTS', 'MATCH_FOLLOWING'] }] });
    const response = await approve(item.id, { subjectIds: [subjectId] });
    expect(response.status).toBe(200);
    const record = await prisma.currentAffair.findUniqueOrThrow({ where: { id: response.body.data.recordId } });
    expect(record).toMatchObject({ caType: 'SCHEME_OR_POLICY', likelyFormats: ['MULTIPLE_STATEMENTS', 'MATCH_FOLLOWING'] });
  });

  it('creates practice questions with the article, hides the key until an answer is checked, and only for published articles', async () => {
    const question = (n: number) => ({ format: 'MULTIPLE_STATEMENTS', questionEn: `Synthetic practice ${n} ${uniq()}`, options: [{ label: 'A', textEn: '1 only' }, { label: 'B', textEn: '1 and 2' }], correctLabel: 'B', explanationEn: 'Synthetic explanation' });
    const base = { headlineEn: `Synthetic with questions ${uniq()}`, summaryEn: 's', contentEn: 'c', contentKind: 'EXPLAINER', originalUrl: 'https://example.com/q', publishedAt: '2090-01-01T00:00:00Z', retrievedAt: '2090-01-02T00:00:00Z', aiDrafted: true };
    const invalid = await request(app).post('/api/v1/admin/imports').set(asAdmin()).send({ formatVersion: 1, kind: 'ARTICLE', source: { name: sourceName }, items: [{ ...base, practiceQuestions: [{ ...question(1), correctLabel: 'Z' }] }] });
    expect(invalid.status).toBe(400);
    const [item] = await stage({ formatVersion: 1, kind: 'ARTICLE', source: { name: sourceName }, items: [{ ...base, practiceQuestions: [question(1), question(2)] }] });
    const response = await approve(item.id, { subjectIds: [subjectId] });
    expect(response.status).toBe(200);
    const articleId = response.body.data.recordId as string;
    const stored = await prisma.newsPracticeQuestion.findMany({ where: { currentAffairId: articleId }, orderBy: { position: 'asc' } });
    expect(stored).toHaveLength(2);
    expect((await request(app).get(`/api/v1/news/${articleId}`)).status).toBe(404);
    expect((await request(app).post(`/api/v1/news/practice/${stored[0].id}/check`).send({ label: 'B' })).status).toBe(404);
    expect((await request(app).post(`/api/v1/admin/news/${articleId}/publish`).set(asAdmin())).status).toBe(200);
    const page = await request(app).get(`/api/v1/news/${articleId}`);
    expect(page.status).toBe(200);
    expect(page.body.data.practiceQuestions).toHaveLength(2);
    const text = JSON.stringify(page.body);
    for (const hidden of ['correctLabel', 'explanationEn', 'Synthetic explanation']) expect(text).not.toContain(hidden);
    const wrong = await request(app).post(`/api/v1/news/practice/${stored[0].id}/check`).send({ label: 'A' });
    expect(wrong.body.data).toMatchObject({ correct: false, correctLabel: 'B', explanationEn: 'Synthetic explanation' });
    expect((await request(app).post(`/api/v1/news/practice/${stored[0].id}/check`).send({ label: 'B' })).body.data.correct).toBe(true);
    expect((await request(app).delete(`/api/v1/admin/news/practice-questions/${stored[1].id}`).set(asAdmin())).status).toBe(204);
    expect(await prisma.newsPracticeQuestion.count({ where: { currentAffairId: articleId } })).toBe(1);
  });

  it('approving an article creates a draft linked to its source and keeps sourceText private', async () => {
    const tag = uniq();
    const article = { headlineEn: `Synthetic headline ${tag}`, summaryEn: 's', contentEn: 'c', contentKind: 'EDITORIAL', originalUrl: 'https://example.com/a', publishedAt: '2090-01-01T00:00:00Z', retrievedAt: '2090-01-02T00:00:00Z', sourceText: `Synthetic private text ${tag}`, aiDrafted: true };
    const [item] = await stage({ formatVersion: 1, kind: 'ARTICLE', source: { name: sourceName }, items: [article] });
    const response = await approve(item.id, { subjectIds: [subjectId] });
    expect(response.status).toBe(200);
    const source = await prisma.source.findUniqueOrThrow({ where: { name: sourceName } });
    const record = await prisma.currentAffair.findUniqueOrThrow({ where: { id: response.body.data.recordId }, include: { examinations: true, subjects: true } });
    expect(record.sourceId).toBe(source.id);
    expect(record.sourceName).toBe(sourceName);
    expect(record.sourceUrl).toBe('https://example.com/a');
    expect(record.status).toBe('VERIFIED');
    expect(record.publicationStatus).toBe('DRAFT');
    expect(record.aiDrafted).toBe(true);
    expect(record.reviewedById).toBe(adminId);
    expect(record.examinations.map((row) => row.examinationId)).toEqual([examinationId]);
    expect(record.subjects.map((row) => row.subjectId)).toEqual([subjectId]);
    expect(record.sourceText).toBe(`Synthetic private text ${tag}`);
    expect((await request(app).post(`/api/v1/admin/news/${record.id}/publish`).set(asAdmin())).status).toBe(200);
    const list = await request(app).get('/api/v1/news?limit=100').set(asStudent());
    expect(list.status).toBe(200);
    expect(list.body.data.some((row: { id: string }) => row.id === record.id)).toBe(true);
    const detail = await request(app).get(`/api/v1/news/${record.id}`).set(asStudent());
    expect(detail.status).toBe(200);
    expect(JSON.stringify(list.body)).not.toContain(`Synthetic private text ${tag}`);
    expect(JSON.stringify(detail.body)).not.toContain(`Synthetic private text ${tag}`);
  });

  it('provenance fields in an edited payload are ignored in favour of the stored item', async () => {
    const tag = uniq();
    const [item] = await stage(pyqDoc([pyqItem({ questionEn: `Synthetic prov ${tag}`, pageNumber: 7, extractionMethod: 'OCR', extractionConfidence: 0.5 })]));
    const response = await approve(item.id, { subjectId, payload: pyqItem({ questionEn: `Synthetic prov ${tag}`, pageNumber: 99, extractionMethod: 'MANUAL', extractionConfidence: 1 }) });
    expect(response.status).toBe(200);
    const question = await prisma.pYQQuestion.findUniqueOrThrow({ where: { id: response.body.data.recordId } });
    expect(question.extractionMethod).toBe('OCR');
    expect(question.pageNumber).toBe(7);
    expect(question.extractionConfidence).toBe(0.5);
  });

  it('aiDrafted and retrievedAt in an edited article payload are ignored', async () => {
    const tag = uniq();
    const article = { headlineEn: `Synthetic prov headline ${tag}`, summaryEn: 's', contentEn: 'c', contentKind: 'EDITORIAL', originalUrl: 'https://example.com/p', publishedAt: '2090-01-01T00:00:00Z', retrievedAt: '2090-01-02T00:00:00Z', aiDrafted: true };
    const [item] = await stage({ formatVersion: 1, kind: 'ARTICLE', source: { name: sourceName }, items: [article] });
    const response = await approve(item.id, { payload: { ...article, aiDrafted: false, retrievedAt: '2091-05-05T00:00:00Z', summaryEn: 'edited' } });
    expect(response.status).toBe(200);
    const record = await prisma.currentAffair.findUniqueOrThrow({ where: { id: response.body.data.recordId } });
    expect(record.aiDrafted).toBe(true);
    expect(record.retrievedAt?.toISOString()).toBe('2090-01-02T00:00:00.000Z');
    expect(record.summaryEn).toBe('edited');
  });

  it('returns 413 for a body over the 10 MB limit and 400 for malformed JSON', async () => {
    const big = await request(app).post('/api/v1/admin/imports').set(asAdmin()).set('Content-Type', 'application/json').send(`{"x":"${'a'.repeat(11 * 1024 * 1024)}"}`);
    expect(big.status).toBe(413);
    expect(big.body).toEqual({ success: false, error: { message: 'Request body too large' } });
    const bad = await request(app).post('/api/v1/admin/imports').set(asAdmin()).set('Content-Type', 'application/json').send('{not json');
    expect(bad.status).toBe(400);
    expect(bad.body.error.message).toBe('Malformed JSON body');
  });

  it('reject records the note and blocks later approval (409)', async () => {
    const [item] = await stage(pyqDoc([pyqItem({ questionEn: `Synthetic reject ${uniq()}` })]));
    const bad = await request(app).post(`/api/v1/admin/imports/items/${item.id}/reject`).set(asAdmin()).send({});
    expect(bad.status).toBe(400);
    const rejected = await request(app).post(`/api/v1/admin/imports/items/${item.id}/reject`).set(asAdmin()).send({ note: 'Synthetic: garbled OCR' });
    expect(rejected.status).toBe(200);
    const stored = await prisma.importItem.findUniqueOrThrow({ where: { id: item.id } });
    expect(stored).toMatchObject({ status: 'REJECTED', reviewNote: 'Synthetic: garbled OCR', reviewedById: adminId });
    expect((await approve(item.id, { subjectId })).status).toBe(409);
    expect((await request(app).post(`/api/v1/admin/imports/items/${item.id}/reject`).set(asAdmin()).send({ note: 'again' })).status).toBe(409);
  });
});
