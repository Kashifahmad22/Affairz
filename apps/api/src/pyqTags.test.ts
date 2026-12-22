import bcrypt from 'bcryptjs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { prisma } from './lib/prisma';
import { app } from './server';

const suffix = `tags-${Date.now()}`;
const password = 'tags-password-123';
let adminToken = '';
let subjectId = '';
let examId = '';
const asAdmin = () => ({ Authorization: `Bearer ${adminToken}` });
const code = `SYN-${suffix}`;
const meta = { year: 2092, stage: 'PRELIMS', paperCode: code };
const tag = (n: number, extra: Record<string, unknown> = {}) => ({ questionNumber: n, format: 'MULTIPLE_STATEMENTS', subject: `Synthetic Tag Subject ${suffix}`, currentAffairsLevel: 2, caType: 'SCHEME_OR_POLICY', reason: 'synthetic reason', confidence: 0.9, ...extra });

describe('AI-draft pattern tags', () => {
  beforeAll(async () => {
    subjectId = (await prisma.subject.create({ data: { nameEn: `Synthetic Tag Subject ${suffix}` } })).id;
    examId = (await prisma.examination.findUniqueOrThrow({ where: { code: 'UPPCS' } })).id;
    const paper = await prisma.pYQPaper.create({ data: { examinationId: examId, year: 2092, paperName: `Synthetic ${suffix}`, stage: 'PRELIMS', paperCode: code } });
    for (const [n, extra] of [[1, {}], [2, { tagReviewed: true, currentAffairsLevel: 0 }], [3, {}]] as const) {
      await prisma.pYQQuestion.create({ data: { paperId: paper.id, questionNumber: n, questionEn: `Synthetic tagged question ${n} ${suffix}`, verificationStatus: 'VERIFIED', publicationStatus: 'PUBLISHED', ...(n === 3 ? { subjectId } : {}), ...extra } });
    }
    const passwordHash = await bcrypt.hash(password, 4);
    await prisma.user.create({ data: { email: `admin-${suffix}@example.com`, name: 'Tag Admin', passwordHash, role: 'ADMIN' } });
    adminToken = (await request(app).post('/api/v1/auth/login').send({ email: `admin-${suffix}@example.com`, password })).body.data.token;
  });
  afterAll(async () => {
    await prisma.pYQQuestion.deleteMany({ where: { paper: { paperCode: code } } });
    await prisma.pYQPaper.deleteMany({ where: { paperCode: code } });
    await prisma.subject.deleteMany({ where: { id: subjectId } });
    const admins = await prisma.user.findMany({ where: { email: { endsWith: `${suffix}@example.com` } }, select: { id: true } });
    await prisma.auditLog.deleteMany({ where: { actorId: { in: admins.map((a) => a.id) } } });
    await prisma.user.deleteMany({ where: { email: { endsWith: `${suffix}@example.com` } } });
    await prisma.$disconnect();
  });

  it('requires an admin', async () => {
    expect((await request(app).post('/api/v1/admin/pyqs/tags').send({ meta, tags: [tag(1)] })).status).toBe(401);
  });

  it('applies tags, keeps reviewed questions and existing subjects, and reports misses', async () => {
    const response = await request(app).post('/api/v1/admin/pyqs/tags').set(asAdmin()).send({ meta, tags: [tag(1), tag(2), tag(3), tag(9)] });
    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({ applied: 2, skippedReviewed: 1, notFound: [9], subjectSet: 1, subjectKept: 1 });
    const audit = await prisma.auditLog.findFirst({ where: { action: 'pyq.tags.apply', metadata: { path: ['year'], equals: 2092 } }, orderBy: { at: 'desc' } });
    expect(audit).toMatchObject({ entityType: 'pyq', metadata: { year: 2092, applied: 2, skippedReviewed: 1 } }); // counts only, no tag reasons
    const rows = await prisma.pYQQuestion.findMany({ where: { paper: { paperCode: code } }, orderBy: { questionNumber: 'asc' } });
    expect(rows[0]).toMatchObject({ format: 'MULTIPLE_STATEMENTS', currentAffairsLevel: 2, currentAffairsType: 'SCHEME_OR_POLICY', tagMethod: 'AI-draft', tagReviewed: false, subjectId });
    expect(rows[1].currentAffairsLevel).toBe(0);
  });

  it('answers 404 for an unknown paper and rejects bad tags', async () => {
    expect((await request(app).post('/api/v1/admin/pyqs/tags').set(asAdmin()).send({ meta: { ...meta, paperCode: 'NOPE' }, tags: [tag(1)] })).status).toBe(404);
    expect((await request(app).post('/api/v1/admin/pyqs/tags').set(asAdmin()).send({ meta, tags: [tag(1, { currentAffairsLevel: 7 })] })).status).toBe(400);
  });

  it('students get the tags they need and filters work, but never the AI reasoning', async () => {
    const list = await request(app).get('/api/v1/pyqs?currentAffairs=true&caType=SCHEME_OR_POLICY&format=MULTIPLE_STATEMENTS&year=2092');
    expect(list.status).toBe(200);
    expect(list.body.data.length).toBe(2);
    expect(list.body.data[0]).toMatchObject({ currentAffairsLevel: 2, currentAffairsType: 'SCHEME_OR_POLICY' });
    const text = JSON.stringify(list.body);
    for (const hidden of ['tagReason', 'tagConfidence', 'tagMethod', 'synthetic reason', 'correctOptionId']) expect(text).not.toContain(hidden);
  });

  it('serves an aggregate pattern profile without question text', async () => {
    const response = await request(app).get('/api/v1/pyqs/pattern');
    expect(response.status).toBe(200);
    expect(response.body.data.byYear.find((y: { year: number }) => y.year === 2092)).toMatchObject({ questions: 3, currentAffairs: 2 });
    expect(JSON.stringify(response.body)).not.toContain('Synthetic tagged question');
  });
});
