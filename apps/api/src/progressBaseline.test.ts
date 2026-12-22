import bcrypt from 'bcryptjs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { prisma } from './lib/prisma';
import { app } from './server';

/**
 * B5.0: GET /practice/progress over the real database, as it behaves before Progress Insights.
 * Pins the current multi-subject attribution of a current-affairs answer (D3 later makes it deterministic and
 * deliberately changes only WHICH subject receives it), the response shape, and that no answer-key data is exposed.
 */
const suffix = `progbase-${Date.now()}`;
const password = 'progress-baseline-123';
const api = (path: string) => `/api/v1${path}`;
let studentId = ''; let otherId = ''; let token = ''; let otherToken = '';
let subjectIds: string[] = []; let articleId = ''; let questionId = '';
const names = () => [`Alpha ${suffix}`, `Zulu ${suffix}`];
const get = async (t: string) => { const r = await request(app).get(api('/practice/progress?tzOffset=330')).set({ Authorization: `Bearer ${t}` }); expect(r.status).toBe(200); return r.body.data; };
const keysOf = (value: unknown, found = new Set<string>()): Set<string> => {
  if (Array.isArray(value)) value.forEach((v) => keysOf(v, found)); else if (value && typeof value === 'object') for (const [k, v] of Object.entries(value)) { found.add(k); keysOf(v, found); }
  return found;
};

describe('GET /practice/progress baseline (database)', () => {
  beforeAll(async () => {
    const mk = async (label: string) => {
      const user = await prisma.user.create({ data: { email: `${label}-${suffix}@example.com`, name: `Base ${label}`, passwordHash: await bcrypt.hash(password, 4), role: 'STUDENT' } });
      const t = (await request(app).post(api('/auth/login')).send({ email: user.email, password })).body.data.token as string;
      return { id: user.id, t };
    };
    const a = await mk('a'); const b = await mk('b'); studentId = a.id; token = a.t; otherId = b.id; otherToken = b.t;
    // Inserted Zulu first so that "first inserted" and "first alphabetical" differ.
    for (const nameEn of [names()[1]!, names()[0]!]) subjectIds.push((await prisma.subject.create({ data: { nameEn } })).id);
    const article = await prisma.currentAffair.create({ data: { headlineEn: `Base article ${suffix}`, summaryEn: 'S', contentEn: 'C', sourceName: 'src', publishedAt: new Date('2031-04-15T00:00:00Z'), publicationStatus: 'PUBLISHED' } });
    articleId = article.id;
    for (const subjectId of subjectIds) await prisma.currentAffairSubject.create({ data: { currentAffairId: articleId, subjectId } });
    questionId = (await prisma.newsPracticeQuestion.create({ data: { currentAffairId: articleId, format: 'SINGLE_CORRECT', questionEn: `Base Q ${suffix}`, options: [{ label: 'A', textEn: 'one' }, { label: 'B', textEn: 'two' }], correctLabel: 'B', explanationEn: `Base explanation ${suffix}`, published: true } })).id;
    await prisma.newsQuestionAttempt.create({ data: { userId: studentId, newsQuestionId: questionId, selectedLabel: 'B', isCorrect: true, createdAt: new Date('2031-04-16T05:00:00Z') } });
  });
  afterAll(async () => {
    await prisma.newsQuestionAttempt.deleteMany({ where: { userId: { in: [studentId, otherId] } } });
    await prisma.currentAffair.deleteMany({ where: { id: articleId } });
    await prisma.subject.deleteMany({ where: { id: { in: subjectIds } } });
    await prisma.user.deleteMany({ where: { id: { in: [studentId, otherId] } } });
    await prisma.$disconnect();
  });

  it('requires sign-in', async () => { expect((await request(app).get(api('/practice/progress'))).status).toBe(401); });

  it('counts a current-affairs answer for an article with two subjects under exactly one of them, once', async () => {
    const body = await get(token);
    const mine = body.bySubject.filter((s: { subject: string }) => names().includes(s.subject));
    expect(mine).toHaveLength(1);
    expect(mine[0]).toMatchObject({ attempted: 1, correct: 1, wrong: 0, accuracy: 100 });
    expect(body.bySubject.reduce((n: number, s: { attempted: number }) => n + s.attempted, 0)).toBe(1);
    expect(body.totals).toMatchObject({ attempted: 1, correct: 1, accuracy: 100 });
    expect(body.practice).toMatchObject({ attempted: 1, correct: 1 });
    expect(body.pyq.attempted).toBe(0); expect(body.repeats).toBe(0);
  });

  it('keeps the response shape, the student calendar day for the offset, and nothing but the student own answers', async () => {
    const body = await get(token);
    expect(Object.keys(body).sort()).toEqual(['bySubject', 'days', 'practice', 'pyq', 'recent', 'repeats', 'streak', 'today', 'totals']);
    expect(body.days).toEqual([{ date: '2031-04-16', answered: 1, correct: 1 }]);
    expect(body.recent).toHaveLength(1);
    expect(body.recent[0]).toMatchObject({ mode: 'PRACTICE', outcome: 'correct', counted: true, question: { kind: 'CA', articleId } });
    const other = await get(otherToken);
    expect(other.totals.attempted).toBe(0); expect(other.bySubject).toEqual([]); expect(other.days).toEqual([]);
  });

  it('exposes no answer-key, source or reviewer fields', async () => {
    const keys = keysOf(await get(token));
    for (const forbidden of ['correctOptionId', 'correctLabel', 'sourceText', 'structuredData', 'explanationEn', 'options', 'reviewStatus', 'aiMetadata']) expect(keys.has(forbidden), forbidden).toBe(false);
  });

  it('reports accuracy 0 with no scored answers over the real endpoint', async () => {
    const body = await get(otherToken);
    expect(body.totals).toMatchObject({ attempted: 0, accuracy: 0 }); expect(body.streak).toEqual({ current: 0, best: 0, studiedToday: false });
  });
});
