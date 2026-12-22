import bcrypt from 'bcryptjs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { prisma } from './lib/prisma';
import { app } from './server';

const suffix = `cnt-${Date.now()}`;
const password = 'content-password-123';
const url = '/api/v1/admin/insights/content';
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
const DAY = 86_400_000;
const LONG = `Which of the following statements about the Content test ${suffix} is correct? ${'padding '.repeat(40)}`;
const SECRET_SOURCE = `SECRET-SOURCE-TEXT-${suffix}`;
const SECRET_EXPLANATION = `SECRET-EXPLANATION-${suffix}`;
let adminToken = ''; let studentToken = ''; let paperId = ''; let firstSubject = ''; const articleIds: string[] = []; const userIds: string[] = []; const subjectIds: string[] = [];
const get = async () => (await request(app).get(url).set(auth(adminToken))).body.data;
const subjectRow = (data: { coverage: { subject: string }[] }, name: string) => data.coverage.find((r) => r.subject === name) as Record<string, number | string>;

describe('admin content overview', () => {
  beforeAll(async () => {
    const passwordHash = await bcrypt.hash(password, 4);
    const admin = await prisma.user.create({ data: { email: `adm-${suffix}@example.com`, name: 'Content Admin', passwordHash, role: 'ADMIN' } });
    const [s1, s2] = await Promise.all([1, 2].map((i) => prisma.user.create({ data: { email: `s${i}-${suffix}@example.com`, name: `Content Student ${i}`, passwordHash } })));
    userIds.push(admin.id, s1!.id, s2!.id);
    adminToken = (await request(app).post('/api/v1/auth/login').send({ email: `adm-${suffix}@example.com`, password })).body.data.token;
    studentToken = (await request(app).post('/api/v1/auth/login').send({ email: `s1-${suffix}@example.com`, password })).body.data.token;
    firstSubject = `Aaa content ${suffix}`;
    const [first, last] = await Promise.all([firstSubject, `Zzz content ${suffix}`].map((nameEn) => prisma.subject.create({ data: { nameEn } })));
    subjectIds.push(first!.id, last!.id);
    const [t1, t2] = await Promise.all(['Topic one', 'Topic two'].map((nameEn) => prisma.topic.create({ data: { subjectId: first!.id, nameEn: `${nameEn} ${suffix}` } })));
    const exam = await prisma.examination.findUniqueOrThrow({ where: { code: 'UPPCS' } });
    paperId = (await prisma.pYQPaper.create({ data: { examinationId: exam.id, year: 2093, paperName: `Content paper ${suffix}` } })).id;
    const live = { verificationStatus: 'VERIFIED', publicationStatus: 'PUBLISHED' } as const;
    const q1 = await prisma.pYQQuestion.create({ data: { paperId, subjectId: first!.id, topicId: t1!.id, questionNumber: 7, questionEn: LONG, ...live } });
    await prisma.pYQQuestion.create({ data: { paperId, subjectId: first!.id, topicId: t2!.id, questionEn: 'a draft', verificationStatus: 'DRAFT' } });
    await prisma.pYQQuestion.create({ data: { paperId, questionEn: 'live but with no subject', ...live } });
    const liveArticle = { status: 'VERIFIED', publicationStatus: 'PUBLISHED', summaryEn: 's', contentEn: 'c', publishedAt: new Date() } as const;
    const a = await prisma.currentAffair.create({ data: { headlineEn: `Tagged article ${suffix}`, sourceName: `Src A ${suffix}`, sourceText: SECRET_SOURCE, ...liveArticle,
      subjects: { create: [{ subjectId: last!.id }, { subjectId: first!.id }] }, mappings: { create: [{ pyqQuestionId: q1.id, examinationId: exam.id }] } } });
    const b = await prisma.currentAffair.create({ data: { headlineEn: `AI article ${suffix}`, sourceName: `Src B ${suffix}`, aiDrafted: true, ...liveArticle } });
    const c = await prisma.currentAffair.create({ data: { headlineEn: `Old AI draft ${suffix}`, sourceName: `Src C ${suffix}`, aiDrafted: true, status: 'DRAFT', summaryEn: 's', contentEn: 'c', publishedAt: new Date(), createdAt: new Date(Date.now() - 20 * DAY) } });
    articleIds.push(a.id, b.id, c.id);
    const question = { format: 'SINGLE_CORRECT', questionEn: 'q', options: [], correctLabel: 'C', explanationEn: SECRET_EXPLANATION } as const;
    await prisma.newsPracticeQuestion.createMany({ data: [{ currentAffairId: a.id, ...question }, { currentAffairId: a.id, ...question, position: 1 },
      { currentAffairId: a.id, ...question, position: 2, published: false, createdAt: new Date(Date.now() - 20 * DAY) }] });
    await prisma.currentAffairBookmark.createMany({ data: [{ userId: s1!.id, currentAffairId: a.id }, { userId: s2!.id, currentAffairId: a.id }, { userId: admin.id, currentAffairId: b.id }] });
    await prisma.userBookmark.createMany({ data: [{ userId: s1!.id, pyqQuestionId: q1.id }, { userId: s2!.id, pyqQuestionId: q1.id }] });
  });
  afterAll(async () => {
    await prisma.currentAffair.deleteMany({ where: { id: { in: articleIds } } });
    await prisma.pYQQuestion.deleteMany({ where: { paperId } });
    await prisma.pYQPaper.deleteMany({ where: { id: paperId } });
    await prisma.subject.deleteMany({ where: { id: { in: subjectIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await prisma.$disconnect();
  });

  it('is closed to visitors (401) and students (403)', async () => {
    expect((await request(app).get(url)).status).toBe(401);
    expect((await request(app).get(url).set(auth(studentToken))).status).toBe(403);
  });

  it('counts only live content per subject, puts a tagged article under the first subject in alphabetical order, and shows topics with no live question', async () => {
    const data = await get();
    expect(subjectRow(data, firstSubject)).toMatchObject({ topics: 2, topicsWithoutPyq: 1, livePyqs: 1, liveArticles: 1, livePracticeQuestions: 2 });
    expect(subjectRow(data, `Zzz content ${suffix}`)).toMatchObject({ topics: 0, livePyqs: 0, liveArticles: 0, livePracticeQuestions: 0 });
    const names = data.coverage.map((r: { subject: string }) => r.subject);
    expect(names.indexOf(firstSubject)).toBeLessThan(names.indexOf(`Zzz content ${suffix}`));
    expect(data.coverage.at(-1).subject).toBe('Not tagged to a subject');
    expect(data.coverage.at(-1).livePyqs).toBeGreaterThanOrEqual(1);
  });

  it('reports links, source mix, funnel and waiting drafts', async () => {
    const data = await get();
    expect(data.mapping.articlesWithoutLink).toBeGreaterThanOrEqual(1); // the AI article has no link
    expect(data.mapping.pyqsWithoutLink).toBeGreaterThanOrEqual(1);     // the untagged live question has no link
    expect(data.mapping.liveArticles).toBeGreaterThanOrEqual(data.mapping.articlesWithoutLink);
    const sources = data.sourceMix.bySource.map((r: { name: string }) => r.name);
    expect(sources.length).toBeLessThanOrEqual(9);
    expect(data.sourceMix.aiDrafted).toBeGreaterThanOrEqual(1);
    expect(data.sourceMix.byKind.length).toBeGreaterThanOrEqual(1);
    expect(data.funnel.articles.total).toBeGreaterThanOrEqual(3);
    expect(data.funnel.pyqs.draft).toBeGreaterThanOrEqual(1);
    expect(data.drafts.staleAfterDays).toBe(14);
    expect(data.drafts.aiArticles.waitingAWhile).toBeGreaterThanOrEqual(1);
    expect(data.drafts.aiArticles.total).toBeGreaterThanOrEqual(data.drafts.aiArticles.waitingAWhile);
    expect(data.drafts.aiQuestions.waitingAWhile).toBeGreaterThanOrEqual(1);
  });

  it('lists the most saved items from students only, with a short admin-only snippet', async () => {
    const data = await get();
    const article = data.topSaved.articles.find((r: { headline: string }) => r.headline === `Tagged article ${suffix}`);
    expect(article).toEqual({ headline: `Tagged article ${suffix}`, saves: 2 });
    expect(data.topSaved.articles.find((r: { headline: string }) => r.headline === `AI article ${suffix}`)).toBeUndefined(); // only an administrator saved it
    const pyq = data.topSaved.pyqs.find((r: { paperName: string }) => r.paperName === `Content paper ${suffix}`);
    expect(pyq).toMatchObject({ year: 2093, questionNumber: 7, saves: 2 });
    expect(pyq.snippet.length).toBe(140);
    expect(pyq.snippet.endsWith('…')).toBe(true);
    expect(data.topSaved.articles.length).toBeLessThanOrEqual(10);
  });

  it("repeats the evaluation desk's numbers as plain numbers only", async () => {
    const { mappingQuality } = await get();
    for (const run of mappingQuality.latestRuns) {
      expect(['LINKING', 'BACKTEST']).toContain(run.kind);
      for (const metric of run.metrics) expect(typeof metric.value).toBe('number');
    }
    expect(mappingQuality.judgments.total).toBe(mappingQuality.judgments.high + mappingQuality.judgments.medium + mappingQuality.judgments.low + mappingQuality.judgments.notRelated);
  });

  it('says what is not collected and defines every figure', async () => {
    const data = await get();
    expect(data.notCollected.map((n: { key: string }) => n.key)).toEqual(['reads', 'engagement', 'cadence']);
    for (const key of ['coverage', 'mapping', 'sourceMix', 'funnel', 'drafts', 'topSaved', 'mappingQuality']) expect(typeof data.definitions[key], key).toBe('string');
  });

  it('never carries an answer key, source text, an explanation, a student or an e-mail address', async () => {
    const text = JSON.stringify(await get());
    for (const key of ['correctOptionId', 'correctLabel', 'sourceText', 'structuredData', 'aiMetadata', 'reviewedById', 'judgedById', 'passwordHash', 'userId', 'email']) expect(text, key).not.toContain(`"${key}"`);
    for (const secret of [SECRET_SOURCE, SECRET_EXPLANATION, 'example.com', 'Content Student', 'Content Admin']) expect(text, secret).not.toContain(secret);
  });
});
