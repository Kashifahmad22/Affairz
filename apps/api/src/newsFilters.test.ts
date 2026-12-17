import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { prisma } from './lib/prisma';
import { app } from './server';

const suffix = `nf-${Date.now()}`;
const sourceName = `Synthetic Filter Source ${suffix}`;
let subjectId = '';
let otherSubjectId = '';

const article = (title: string, extra: Record<string, unknown>) => prisma.currentAffair.create({ data: { headlineEn: `${title} ${suffix}`, summaryEn: 's', contentEn: 'c', sourceName, publishedAt: new Date('2091-05-01T00:00:00Z'), status: 'VERIFIED', publicationStatus: 'PUBLISHED', ...extra } });

describe('news list filters', () => {
  beforeAll(async () => {
    subjectId = (await prisma.subject.create({ data: { nameEn: `Synthetic Filter Subject ${suffix}` } })).id;
    otherSubjectId = (await prisma.subject.create({ data: { nameEn: `Synthetic Other Subject ${suffix}` } })).id;
    await article('Scheme item', { caType: 'SCHEME_OR_POLICY', likelyFormats: ['MULTIPLE_STATEMENTS', 'SINGLE_CORRECT'], subjects: { create: [{ subjectId }] }, practiceQuestions: { create: [{ format: 'SINGLE_CORRECT', questionEn: 'q', options: [], correctLabel: 'A', explanationEn: 'e' }] } });
    await article('Sports item', { caType: 'SPORTS', likelyFormats: ['MATCH_FOLLOWING'], subjects: { create: [{ subjectId: otherSubjectId }] } });
    await article('Draft item', { caType: 'SCHEME_OR_POLICY', publicationStatus: 'DRAFT', subjects: { create: [{ subjectId }] } });
  });
  afterAll(async () => {
    await prisma.currentAffair.deleteMany({ where: { sourceName } });
    await prisma.subject.deleteMany({ where: { id: { in: [subjectId, otherSubjectId] } } });
    await prisma.$disconnect();
  });

  const titles = async (query: string) => ((await request(app).get(`/api/v1/news?pageSize=50&${query}`)).body.data as { headlineEn: string }[]).map((row) => row.headlineEn.replace(` ${suffix}`, '')).filter((title) => /item$/.test(title));

  it('filters by subject, kind and likely question style, and never lists drafts', async () => {
    expect(await titles(`subjectId=${subjectId}`)).toEqual(['Scheme item']);
    expect(await titles('caType=SPORTS')).toEqual(['Sports item']);
    expect(await titles('format=MULTIPLE_STATEMENTS')).toEqual(['Scheme item']);
    expect(await titles(`caType=SCHEME_OR_POLICY&format=MATCH_FOLLOWING`)).toEqual([]);
    expect((await titles('')).sort()).toEqual(['Scheme item', 'Sports item']);
  });

  it('ignores unknown filter values instead of failing, and reports the practice question count', async () => {
    const response = await request(app).get('/api/v1/news?pageSize=50&caType=NOPE&format=ESSAY&subjectId=not-a-uuid');
    expect(response.status).toBe(200);
    const scheme = (response.body.data as { headlineEn: string; _count: { practiceQuestions: number } }[]).find((row) => row.headlineEn.startsWith('Scheme item'));
    expect(scheme?._count.practiceQuestions).toBe(1);
  });
});
