import bcrypt from 'bcryptjs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { prisma } from './lib/prisma';
import { app } from './server';
import { approveItem } from './modules/imports/approve';
import { shuffledRights } from './modules/editions/brief';

const suffix = `ed-${Date.now()}`;
const password = 'editions-password-123';
const DATE = '2093-02-14';
const OTHER_DATE = '2093-02-15';
let adminId = '';
let adminToken = '';
let subjectId = '';
const asAdmin = () => ({ Authorization: `Bearer ${adminToken}` });

const question = { format: 'SINGLE_CORRECT', questionEn: `Which body? ${suffix}`, options: [{ label: 'A', textEn: 'One' }, { label: 'B', textEn: 'Two' }], correctLabel: 'B', explanationEn: 'Because two.' };
const article = (headline: string, date = DATE) => ({
  headlineEn: `${headline} ${suffix}`, summaryEn: 'Own-words summary.', contentEn: 'Own-words note. Source: synthetic, p. 1.', importantFacts: ['A fact'],
  contentKind: 'NEWS', originalUrl: 'https://example.com/', publishedAt: `${date}T00:00:00Z`, retrievedAt: `${DATE}T08:00:00Z`, aiDrafted: true,
  caType: 'SCHEME_OR_POLICY', likelyFormats: ['SINGLE_CORRECT'], suggestedSubjects: [], practiceQuestions: [question],
});
const brief = (extra: Record<string, unknown> = {}) => ({
  date: DATE, editionLabel: 'Synthetic edition',
  snapshot: [{ line: 'First thing to know.', paper: 'GS-II Polity', headline: `Alpha ${suffix}` }],
  staticLinks: [{ topic: 'Static topic', headline: `Alpha ${suffix}`, staticConcepts: ['Concept one'], pyqAngle: 'Typically asked as statements.' }],
  examTraps: [{ trap: 'Do not confuse X with Y.', correct: 'X is right.' }],
  mains: [{ marks: 8, words: 125, paper: 'GS-V', questionEn: 'Discuss the synthetic issue.', modelStructure: { introduction: 'SECRET-INTRO', corePoints: ['SECRET-CORE-1', 'SECRET-CORE-2'], upContextAndData: 'SECRET-UP', conclusion: 'SECRET-END' } }],
  recall: {
    fillBlanks: [{ statement: 'The capital is ____.', answer: 'SECRET-BLANK' }],
    matchPairs: [{ left: 'L1', right: 'SECRET-R1' }, { left: 'L2', right: 'SECRET-R2' }, { left: 'L3', right: 'SECRET-R3' }, { left: 'L4', right: 'SECRET-R4' }],
  },
  ...extra,
});
const doc = (name: string, items: unknown[], edition?: unknown) => ({ formatVersion: 1, kind: 'ARTICLE', source: { name }, ...(edition ? { edition } : {}), items });

describe('daily newspaper editions', () => {
  beforeAll(async () => {
    subjectId = (await prisma.subject.create({ data: { nameEn: `Synthetic Edition Subject ${suffix}` } })).id;
    adminId = (await prisma.user.create({ data: { email: `admin-${suffix}@example.com`, name: 'Edition Admin', passwordHash: await bcrypt.hash(password, 4), role: 'ADMIN' } })).id;
    adminToken = (await request(app).post('/api/v1/auth/login').send({ email: `admin-${suffix}@example.com`, password })).body.data.token;
  });
  afterAll(async () => {
    await prisma.dailyEdition.deleteMany({ where: { editionDate: { in: [new Date(`${DATE}T00:00:00Z`), new Date(`${OTHER_DATE}T00:00:00Z`)] }, source: { name: { in: ['The Hindu', 'The Indian Express'] } } } });
    await prisma.currentAffair.deleteMany({ where: { headlineEn: { endsWith: suffix } } });
    await prisma.importBatch.deleteMany({ where: { createdById: adminId } });
    await prisma.subject.deleteMany({ where: { id: subjectId } });
    await prisma.user.deleteMany({ where: { id: adminId } });
    await prisma.$disconnect();
  });

  it('knows both newspapers as sources after the migration', async () => {
    const names = (await prisma.source.findMany({ where: { name: { in: ['The Hindu', 'The Indian Express'] } } })).map((row) => row.name).sort();
    expect(names).toEqual(['The Hindu', 'The Indian Express']);
  });

  it('rejects an edition whose dates, headlines or language do not line up', async () => {
    const post = (body: object) => request(app).post('/api/v1/admin/imports').set(asAdmin()).send(body);
    const wrongDay = await post(doc('The Hindu', [article('Alpha', OTHER_DATE)], brief()));
    expect(wrongDay.status).toBe(400);
    expect(JSON.stringify(wrongDay.body)).toMatch(/edition date/);
    const unknownHeadline = await post(doc('The Hindu', [article('Alpha')], brief({ snapshot: [{ line: 'x', paper: 'GS-II', headline: 'No such article' }] })));
    expect(unknownHeadline.status).toBe(400);
    const hindi = await post(doc('The Hindu', [article('Alpha')], brief({ examTraps: [{ trap: 'नमस्ते', correct: 'x' }] })));
    expect(hindi.status).toBe(400);
    const noBlank = await post(doc('The Hindu', [article('Alpha')], brief({ recall: { fillBlanks: [{ statement: 'No gap here', answer: 'x' }], matchPairs: [] } })));
    expect(noBlank.status).toBe(400);
    const twoPairs = await post(doc('The Hindu', [article('Alpha')], brief({ recall: { fillBlanks: [], matchPairs: [{ left: 'a', right: 'b' }, { left: 'c', right: 'd' }] } })));
    expect(twoPairs.status).toBe(400);
  });

  it('keeps the brief and its articles hidden until a person approves and publishes, then serves both per paper and per day', async () => {
    const staged = await request(app).post('/api/v1/admin/imports').set(asAdmin()).send(doc('The Hindu', [article('Alpha'), article('Beta')], brief()));
    expect(staged.status).toBe(201);
    const batchId = staged.body.data.batch.id as string;
    const draft = await prisma.dailyEdition.findFirstOrThrow({ where: { importBatchId: batchId } });
    expect(draft.publicationStatus).toBe('DRAFT');
    expect((await request(app).get(`/api/v1/news/editions/the-hindu/${DATE}`)).status).toBe(404);

    const items = await prisma.importItem.findMany({ where: { batchId }, orderBy: { position: 'asc' } });
    for (const item of items) await approveItem(item.id, adminId, { subjectIds: [subjectId] });
    expect((await request(app).get(`/api/v1/news/editions/the-hindu/${DATE}`)).status).toBe(404);

    const published = await request(app).post(`/api/v1/admin/imports/${batchId}/publish-approved`).set(asAdmin());
    expect(published.body.data.published).toBe(2);
    expect((await prisma.dailyEdition.findUniqueOrThrow({ where: { id: draft.id } })).publicationStatus).toBe('PUBLISHED');

    const edition = await request(app).get(`/api/v1/news/editions/the-hindu/${DATE}`);
    expect(edition.status).toBe(200);
    expect(edition.body.data).toMatchObject({ paper: 'the-hindu', paperName: 'The Hindu', date: DATE, counts: { articles: 2, practiceQuestions: 2 } });
    expect(edition.body.data.snapshot[0].articleId).toEqual(expect.any(String));
    expect(edition.body.data.mains[0]).toEqual({ index: 0, marks: 8, words: 125, paper: 'GS-V', questionEn: 'Discuss the synthetic issue.' });
    expect(edition.body.data.matchPairs.left).toEqual(['L1', 'L2', 'L3', 'L4']);
    expect(edition.body.data.matchPairs.right.sort()).toEqual(['SECRET-R1', 'SECRET-R2', 'SECRET-R3', 'SECRET-R4']);
    // The answer parts never ride along with the edition.
    const text = JSON.stringify(edition.body);
    for (const secret of ['SECRET-INTRO', 'SECRET-CORE', 'SECRET-UP', 'SECRET-END', 'SECRET-BLANK', 'modelStructure', 'aiDrafted', 'importBatchId']) expect(text).not.toContain(secret);

    // Other paper / other day: nothing.
    expect((await request(app).get(`/api/v1/news/editions/the-indian-express/${DATE}`)).status).toBe(404);
    expect((await request(app).get(`/api/v1/news/editions/the-hindu/${OTHER_DATE}`)).status).toBe(404);
    expect((await request(app).get('/api/v1/news/editions/the-hindu/2093-02-31')).status).toBe(404);
    expect((await request(app).get('/api/v1/news/editions/nope/2093-02-14')).status).toBe(404);

    // Answers only on request.
    const id = edition.body.data.id as string;
    const mains = await request(app).post(`/api/v1/news/editions/${id}/reveal`).send({ part: 'mains', index: 0 });
    expect(mains.body.data.modelStructure.introduction).toBe('SECRET-INTRO');
    expect((await request(app).post(`/api/v1/news/editions/${id}/reveal`).send({ part: 'blank', index: 0 })).body.data.answer).toBe('SECRET-BLANK');
    expect((await request(app).post(`/api/v1/news/editions/${id}/reveal`).send({ part: 'pairs' })).body.data.pairs).toHaveLength(4);
    expect((await request(app).post(`/api/v1/news/editions/${id}/reveal`).send({ part: 'mains', index: 3 })).status).toBe(404);
    expect((await request(app).post(`/api/v1/news/editions/${id}/reveal`).send({ part: 'weird' })).status).toBeGreaterThanOrEqual(400);
    expect((await request(app).post('/api/v1/news/editions/00000000-0000-4000-8000-000000000000/reveal').send({ part: 'pairs' })).status).toBe(404);

    // The edition shows up in the list of live editions.
    const list = (await request(app).get('/api/v1/news/editions?limit=60')).body.data as { paper: string; date: string }[];
    expect(list).toContainEqual(expect.objectContaining({ paper: 'the-hindu', date: DATE }));
  });

  it('filters the news list by paper and by day, and lists the days of a month', async () => {
    await prisma.currentAffair.create({ data: { headlineEn: `Express item ${suffix}`, summaryEn: 's', contentEn: 'c', sourceName: 'The Indian Express', source: { connect: { name: 'The Indian Express' } }, publishedAt: new Date(`${OTHER_DATE}T00:00:00Z`), status: 'VERIFIED', publicationStatus: 'PUBLISHED', subjects: { create: [{ subjectId }] } } });
    const titles = async (query: string) => ((await request(app).get(`/api/v1/news?pageSize=50&subjectId=${subjectId}&${query}`)).body.data as { headlineEn: string }[]).map((row) => row.headlineEn.replace(` ${suffix}`, '')).sort();
    expect(await titles(`source=the-hindu`)).toEqual(['Alpha', 'Beta']);
    expect(await titles(`source=the-indian-express`)).toEqual(['Express item']);
    expect(await titles(`source=the-hindu&date=${DATE}`)).toEqual(['Alpha', 'Beta']);
    expect(await titles(`source=the-hindu&date=${OTHER_DATE}`)).toEqual([]);
    expect(await titles(`date=${OTHER_DATE}`)).toEqual(['Express item']);
    expect(await titles('month=2093-02')).toEqual(['Alpha', 'Beta', 'Express item']);
    // Unknown values are ignored rather than failing.
    expect(await titles('source=junk&date=2093-02-31')).toEqual(['Alpha', 'Beta', 'Express item']);

    const days = (await request(app).get('/api/v1/news/days?month=2093-02')).body.data as { date: string; articles: number; questions: number }[];
    expect(days).toEqual([{ date: OTHER_DATE, articles: 1, questions: 0 }, { date: DATE, articles: 2, questions: 2 }]);
    const hinduDays = (await request(app).get('/api/v1/news/days?month=2093-02&source=the-hindu')).body.data;
    expect(hinduDays).toEqual([{ date: DATE, articles: 2, questions: 2 }]);
    expect((await request(app).get('/api/v1/news/days')).status).toBe(400);

    const months = (await request(app).get('/api/v1/news/months?source=the-indian-express')).body.data as { month: string; articles: number }[];
    expect(months.find((row) => row.month === '2093-02')).toMatchObject({ articles: 1 });
  });

  it('puts a re-imported edition back to draft until the new batch is published', async () => {
    const staged = await request(app).post('/api/v1/admin/imports').set(asAdmin()).send(doc('The Hindu', [article('Gamma')], brief({ snapshot: [{ line: 'Replaced line.', paper: 'GS-III', headline: `Gamma ${suffix}` }], staticLinks: [] })));
    expect(staged.status).toBe(201);
    expect((await request(app).get(`/api/v1/news/editions/the-hindu/${DATE}`)).status).toBe(404);
    expect(await prisma.dailyEdition.count({ where: { source: { name: 'The Hindu' }, editionDate: new Date(`${DATE}T00:00:00Z`) } })).toBe(1);
  });
});

describe('match puzzle ordering', () => {
  it('never returns the right column in answer order when there is more than one pair', () => {
    const pairs = ['a', 'b', 'c', 'd'].map((right) => ({ right }));
    const shuffled = shuffledRights(pairs).map((entry) => entry.text);
    expect([...shuffled].sort()).toEqual(['a', 'b', 'c', 'd']);
    expect(shuffled).not.toEqual(['a', 'b', 'c', 'd']);
  });
});
