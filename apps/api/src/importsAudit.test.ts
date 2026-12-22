import bcrypt from 'bcryptjs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { prisma } from './lib/prisma';
import { app } from './server';

/** Import review is where content goes live, so each step is recorded: who staged, approved, rejected or published, by id and count, never the question text. */
const suffix = `ia-${Date.now()}`;
const password = 'imports-audit-123';
let token = ''; let adminId = ''; let subjectId = ''; let counter = 0;
const auth = () => ({ Authorization: `Bearer ${token}` });
const base = '/api/v1/admin/imports';
const doc = (items: unknown[], code = `SYN-${suffix}-${counter++}`) => ({ formatVersion: 1, kind: 'PYQ', toolVersion: 'synthetic-0', file: { name: `synthetic-${suffix}.pdf`, sha256: 'b'.repeat(64) }, paper: { year: 2091, stage: 'PRELIMS', paperCode: code, heldOn: '2091-01-01', answerKeyKind: 'NONE' }, items });
const item = (n: number, text: string) => ({ questionNumber: n, questionEn: `${text} ${suffix}`, format: 'SINGLE_CORRECT', extractionMethod: 'MANUAL', options: [{ label: 'A', textEn: 'A' }, { label: 'B', textEn: 'B' }], answerLabel: 'A' });
const stage = async (items: unknown[]) => (await request(app).post(base).set(auth()).send(doc(items))).body.data.batch.id as string;
const itemsOf = async (batchId: string) => (await request(app).get(`${base}/${batchId}/items`).set(auth())).body.data as { id: string }[];
const last = async (action: string) => (await prisma.auditLog.findMany({ where: { actorId: adminId, action }, orderBy: { at: 'desc' }, take: 1 }))[0];

describe('import review is audited', () => {
  beforeAll(async () => {
    subjectId = (await prisma.subject.create({ data: { nameEn: `Imports audit subject ${suffix}` } })).id;
    adminId = (await prisma.user.create({ data: { email: `adm-${suffix}@example.com`, name: 'Imports Audit', passwordHash: await bcrypt.hash(password, 4), role: 'ADMIN' } })).id;
    token = (await request(app).post('/api/v1/auth/login').send({ email: `adm-${suffix}@example.com`, password })).body.data.token;
  });
  afterAll(async () => {
    await prisma.auditLog.deleteMany({ where: { actorId: adminId } });
    await prisma.pYQQuestion.deleteMany({ where: { questionEn: { endsWith: suffix } } });
    await prisma.pYQPaper.deleteMany({ where: { paperCode: { startsWith: `SYN-${suffix}` } } });
    await prisma.importBatch.deleteMany({ where: { createdById: adminId } });
    await prisma.subject.deleteMany({ where: { id: subjectId } });
    await prisma.user.deleteMany({ where: { id: adminId } });
    await prisma.$disconnect();
  });

  it('records a staged import with the batch id and counts, not its content', async () => {
    const batchId = await stage([item(1, 'Staged audit question')]);
    const row = await last('import.stage');
    expect(row).toMatchObject({ entityType: 'import-batch', entityId: batchId, metadata: { kind: 'PYQ', items: 1, flaggedDuplicates: 0 } });
    expect(JSON.stringify(row)).not.toContain('Staged audit question');
  });

  it('records approving and rejecting one item, and nothing when the item is not pending', async () => {
    const batchId = await stage([item(1, 'Approve me'), item(2, 'Reject me')]);
    const [a, b] = await itemsOf(batchId);
    const done = await request(app).post(`${base}/items/${a!.id}/approve`).set(auth()).send({ subjectId });
    expect(done.status).toBe(200);
    expect(await last('import.item.approve')).toMatchObject({ entityType: 'import-item', entityId: a!.id, metadata: { batchId, recordId: done.body.data.recordId } });
    expect((await request(app).post(`${base}/items/${b!.id}/reject`).set(auth()).send({ note: 'a private reviewer note' })).status).toBe(200);
    const rejected = await last('import.item.reject');
    expect(rejected).toMatchObject({ entityId: b!.id, metadata: { batchId } });
    expect(JSON.stringify(rejected)).not.toContain('private reviewer note');
    const before = await prisma.auditLog.count({ where: { actorId: adminId } });
    expect((await request(app).post(`${base}/items/${a!.id}/approve`).set(auth()).send({ subjectId })).status).toBeGreaterThanOrEqual(400);
    expect(await prisma.auditLog.count({ where: { actorId: adminId } })).toBe(before);
  });

  it('records a bulk approve as one row with counts, and a publish as one row', async () => {
    const batchId = await stage([item(1, 'Bulk one'), item(2, 'Bulk two'), item(3, 'Bulk three')]);
    const approved = await request(app).post(`${base}/${batchId}/approve-all`).set(auth()).send({ subjectId });
    expect(approved.body.data.approved).toBe(3);
    expect(await prisma.auditLog.count({ where: { actorId: adminId, action: 'import.item.approve', entityId: { in: (await itemsOf(batchId)).map((i) => i.id) } } })).toBe(0); // no row per item
    expect(await last('import.batch.approve')).toMatchObject({ entityType: 'import-batch', entityId: batchId, metadata: { approved: 3, skipped: 0 } });
    const published = await request(app).post(`${base}/${batchId}/publish-approved`).set(auth());
    expect(published.status).toBe(200);
    expect(await last('import.batch.publish')).toMatchObject({ entityId: batchId, metadata: { published: published.body.data.published, skippedNoAnswer: published.body.data.skippedNoAnswer } });
  });
});
