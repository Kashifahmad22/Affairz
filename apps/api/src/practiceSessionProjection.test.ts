import bcrypt from 'bcryptjs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { prisma } from './lib/prisma';
import { app } from './server';

/**
 * B4 (D8) characterisation of the question objects `GET /practice/session` returns to students. It pins the exact set of keys for a past
 * question and a current-affairs question, their values for a fixed fixture, and that no answer key or internal field is present, so the
 * projection can be moved into one shared function (and reused by a later endpoint) without any change in what students receive.
 */
const suffix = `projection-${Date.now()}`;
const paperName = `Projection Paper ${suffix}`;
const password = 'projection-password-123';
const EXPLANATION = `PYQ explanation ${suffix}`;
const CA_EXPLANATION = `CA explanation ${suffix}`;
let adminToken = ''; let adminId = ''; let examinationId = '';
let subjectId = ''; let pyqId = ''; let articleId = ''; let caId = '';
const asAdmin = () => ({ Authorization: `Bearer ${adminToken}` });
const api = (path: string) => `/api/v1${path}`;
const keysOf = (value: unknown, found = new Set<string>()): Set<string> => {
  if (Array.isArray(value)) value.forEach((entry) => keysOf(entry, found));
  else if (value && typeof value === 'object') for (const [key, entry] of Object.entries(value)) { found.add(key); keysOf(entry, found); }
  return found;
};
type Item = { kind: string; id: string; options: { id: string; label: string; textEn: string }[] } & Record<string, unknown>;
const session = async (query: string) => (await request(app).get(api(`/practice/session?${query}`))).body.data as { available: { pyq: number; ca: number }; questions: Item[] };

describe('practice session question projection (characterisation)', () => {
  beforeAll(async () => {
    examinationId = (await prisma.examination.findUniqueOrThrow({ where: { code: 'UPPCS' } })).id;
    adminId = (await prisma.user.create({ data: { email: `admin-${suffix}@example.com`, name: 'Projection Admin', passwordHash: await bcrypt.hash(password, 4), role: 'ADMIN' } })).id;
    adminToken = (await request(app).post(api('/auth/login')).send({ email: `admin-${suffix}@example.com`, password })).body.data.token;
    const subject = await request(app).post(api('/admin/subjects')).set(asAdmin()).send({ nameEn: `Projection Subject ${suffix}` });
    expect(subject.status).toBe(201); subjectId = subject.body.data.id;
    const pyq = await request(app).post(api('/admin/pyqs')).set(asAdmin()).send({ examinationId, year: 2094, paperName, subjectId, questionEn: `Projection question ${suffix}`, explanationEn: EXPLANATION, structuredData: { marker: `structured ${suffix}` }, options: [{ label: 'A', textEn: 'Option A' }, { label: 'B', textEn: 'Option B' }], correctLabel: 'B' });
    expect(pyq.status).toBe(201); pyqId = pyq.body.data.id;
    expect((await request(app).post(api(`/admin/pyqs/${pyqId}/publish`)).set(asAdmin())).status).toBe(200);
    const article = await request(app).post(api('/admin/news')).set(asAdmin()).send({ headlineEn: `Projection article ${suffix}`, summaryEn: 'Summary', contentEn: 'Content', sourceName: 'Projection source', publishedAt: '2032-04-15T00:00:00.000Z' });
    expect(article.status).toBe(201); articleId = article.body.data.id;
    expect((await request(app).post(api(`/admin/news/${articleId}/publish`)).set(asAdmin())).status).toBe(200);
    caId = (await prisma.newsPracticeQuestion.create({ data: { currentAffairId: articleId, format: 'SINGLE_CORRECT', questionEn: `CA projection question ${suffix}`, options: [{ label: 'A', textEn: 'one' }, { label: 'B', textEn: 'two' }], correctLabel: 'B', explanationEn: CA_EXPLANATION, published: true } })).id;
  });
  afterAll(async () => {
    await prisma.currentAffair.deleteMany({ where: { id: articleId } });
    await prisma.pYQQuestion.deleteMany({ where: { id: pyqId } });
    await prisma.pYQPaper.deleteMany({ where: { paperName } });
    await prisma.subject.deleteMany({ where: { id: subjectId } });
    await prisma.user.deleteMany({ where: { id: adminId } });
    await prisma.$disconnect();
  });

  it('returns a past question with exactly these keys and these values', async () => {
    const body = await session('source=PYQ&count=50&year=2094');
    const item = body.questions.find((q) => q.id === pyqId)!;
    expect(item).toBeTruthy();
    expect(Object.keys(item).sort()).toEqual(['format', 'id', 'kind', 'options', 'paper', 'questionEn', 'subject']);
    const paper = await prisma.pYQPaper.findFirstOrThrow({ where: { paperName }, select: { answerKeyKind: true } });
    expect(item).toMatchObject({ kind: 'PYQ', format: 'SINGLE_CORRECT', questionEn: `Projection question ${suffix}`, subject: `Projection Subject ${suffix}`, paper: { year: 2094, paperName, answerKeyKind: paper.answerKeyKind } });
    expect(Object.keys(item.paper as object).sort()).toEqual(['answerKeyKind', 'paperName', 'year']);
    expect(item.options.map((o) => Object.keys(o).sort())).toEqual([['id', 'label', 'textEn'], ['id', 'label', 'textEn']]);
    expect(item.options.map((o) => [o.label, o.textEn])).toEqual([['A', 'Option A'], ['B', 'Option B']]);
    expect(item.options.every((o) => /^[0-9a-f-]{36}$/.test(o.id))).toBe(true);
  });

  it('returns a current-affairs question with exactly these keys and these values', async () => {
    const body = await session('source=CA&count=50&month=2032-04');
    const item = body.questions.find((q) => q.id === caId)!;
    expect(item).toBeTruthy();
    expect(Object.keys(item).sort()).toEqual(['article', 'format', 'id', 'kind', 'options', 'paper', 'questionEn', 'subject']);
    expect(item).toMatchObject({ kind: 'CA', format: 'SINGLE_CORRECT', questionEn: `CA projection question ${suffix}`, subject: null, paper: { answerKeyKind: 'AI_DRAFTED' } });
    expect(Object.keys(item.paper as object)).toEqual(['answerKeyKind']);
    const article = item.article as { id: string; headlineEn: string; publishedAt: string };
    expect(Object.keys(article).sort()).toEqual(['headlineEn', 'id', 'publishedAt']);
    expect(article).toMatchObject({ id: articleId, headlineEn: `Projection article ${suffix}` });
    expect(new Date(article.publishedAt).toISOString()).toBe('2032-04-15T00:00:00.000Z');
    expect(item.options).toEqual([{ id: 'A', label: 'A', textEn: 'one' }, { id: 'B', label: 'B', textEn: 'two' }]);
  });

  it('contains no answer key, explanation or internal field anywhere in either response', async () => {
    const forbidden = /correct|explanation|structured|source|review|aidrafted|verification|publication|status|created|updated|reviewer|workflow|marks|negative/i;
    for (const query of ['source=PYQ&count=50&year=2094', 'source=CA&count=50&month=2032-04', 'source=MIXED&count=50']) {
      const response = await request(app).get(api(`/practice/session?${query}`));
      expect(response.status, query).toBe(200);
      const text = JSON.stringify(response.body);
      expect(text, query).not.toContain(EXPLANATION); expect(text, query).not.toContain(CA_EXPLANATION); expect(text, query).not.toContain(`structured ${suffix}`);
      const allowed = new Set(['success', 'data', 'available', 'pyq', 'ca', 'questions', 'kind', 'id', 'format', 'questionEn', 'options', 'label', 'textEn', 'subject', 'paper', 'year', 'paperName', 'answerKeyKind', 'article', 'headlineEn', 'publishedAt']);
      for (const key of keysOf(response.body)) { expect(allowed.has(key), `${query}: unexpected key ${key}`).toBe(true); expect(forbidden.test(key), `${query}: ${key}`).toBe(false); }
    }
  });

  it('hides drafts and unpublished questions', async () => {
    const draft = await prisma.newsPracticeQuestion.create({ data: { currentAffairId: articleId, format: 'SINGLE_CORRECT', questionEn: `Draft ${suffix}`, options: [{ label: 'A', textEn: 'x' }, { label: 'B', textEn: 'y' }], correctLabel: 'A', explanationEn: 'x', published: false } });
    expect((await session('source=CA&count=50&month=2032-04')).questions.some((q) => q.id === draft.id)).toBe(false);
  });
});
