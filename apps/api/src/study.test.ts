import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { prisma } from './lib/prisma';
import { app } from './server';

const suffix = `st-${Date.now()}`;
const sourceName = `Synthetic Study Source ${suffix}`;
let subjectId = '';

describe('study material (flashcards, notes, quiz)', () => {
  beforeAll(async () => {
    subjectId = (await prisma.subject.create({ data: { nameEn: `Synthetic Study Subject ${suffix}` } })).id;
    const base = { summaryEn: 'A short summary', contentEn: 'c', sourceName, publishedAt: new Date('2092-05-01T00:00:00Z'), subjects: { create: [{ subjectId }] } };
    await prisma.currentAffair.create({ data: { ...base, headlineEn: `Published ${suffix}`, importantFacts: ['Fact one', 'Fact two'], sourceText: 'PRIVATE TEXT', status: 'VERIFIED', publicationStatus: 'PUBLISHED', practiceQuestions: { create: [{ format: 'SINGLE_CORRECT', questionEn: 'q?', options: [{ label: 'A', textEn: 'x' }, { label: 'B', textEn: 'y' }], correctLabel: 'B', explanationEn: 'because' }] } } });
    await prisma.currentAffair.create({ data: { ...base, subjects: { create: [{ subjectId }] }, headlineEn: `Draft ${suffix}`, status: 'DRAFT', publicationStatus: 'DRAFT', practiceQuestions: { create: [{ format: 'SINGLE_CORRECT', questionEn: 'hidden', options: [], correctLabel: 'A', explanationEn: 'e' }] } } });
  });
  afterAll(async () => {
    await prisma.currentAffair.deleteMany({ where: { sourceName } });
    await prisma.subject.deleteMany({ where: { id: subjectId } });
    await prisma.$disconnect();
  });

  it('lists published articles with facts for flashcards and notes, never drafts or source text', async () => {
    const response = await request(app).get(`/api/v1/news/study?subjectId=${subjectId}`);
    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(1);
    expect(response.body.data[0].importantFacts).toEqual(['Fact one', 'Fact two']);
    expect(JSON.stringify(response.body)).not.toContain('PRIVATE TEXT');
  });

  it('serves quiz questions without the answer key, only from published articles', async () => {
    const response = await request(app).get(`/api/v1/news/quiz?subjectId=${subjectId}&count=5`);
    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(1);
    expect(response.body.data[0].questionEn).toBe('q?');
    expect(JSON.stringify(response.body)).not.toMatch(/correctLabel|explanationEn|because/);
  });

  it('filters by month of publication and ignores a malformed month', async () => {
    expect((await request(app).get(`/api/v1/news/study?subjectId=${subjectId}&month=2092-05`)).body.data).toHaveLength(1);
    expect((await request(app).get(`/api/v1/news/study?subjectId=${subjectId}&month=2092-06`)).body.data).toHaveLength(0);
    expect((await request(app).get(`/api/v1/news/quiz?subjectId=${subjectId}&month=2092-06`)).body.data).toHaveLength(0);
    expect((await request(app).get(`/api/v1/news/study?subjectId=${subjectId}&month=junk`)).body.data).toHaveLength(1);
  });

  it('filters the news list by month and lists the months that have published articles', async () => {
    const inMay = (await request(app).get(`/api/v1/news?subjectId=${subjectId}&month=2092-05`)).body;
    expect(inMay.data).toHaveLength(1);
    expect(inMay.meta.total).toBe(1);
    expect((await request(app).get(`/api/v1/news?subjectId=${subjectId}&month=2092-06`)).body.data).toHaveLength(0);
    expect((await request(app).get(`/api/v1/news?subjectId=${subjectId}&month=junk`)).body.data).toHaveLength(1);
    const months = (await request(app).get('/api/v1/news/months')).body.data as { month: string; articles: number; questions: number }[];
    expect(months.find((row) => row.month === '2092-05')).toMatchObject({ articles: 1 });
    expect(months.map((row) => row.month)).toEqual([...months.map((row) => row.month)].sort().reverse());
  });

  it('ignores a malformed subject filter', async () => {
    expect((await request(app).get('/api/v1/news/study?subjectId=nope')).status).toBe(200);
    expect((await request(app).get('/api/v1/news/quiz?subjectId=nope&count=abc')).status).toBe(200);
  });
});
