import bcrypt from 'bcryptjs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { prisma } from './lib/prisma';
import { app } from './server';
import { loadMistakes } from './modules/practice/mistakes';

/** B4.2b: GET /practice/mistakes - what a student gets back, who can see it, ordering/paging, and honest truncation. */
const suffix = `mistakes-${Date.now()}`;
const password = 'mistakes-password-123';
const paperName = `Mistakes Paper ${suffix}`;
let adminToken = ''; let adminId = ''; let examinationId = ''; let subjectId = ''; let otherSubjectId = '';
let studentA = { id: '', token: '' }; let studentB = { id: '', token: '' };
let articleId = ''; let draftArticleId = '';
const pyq: Record<string, { id: string; wrong: string; right: string }> = {};
const ca: Record<string, string> = {};
const asAdmin = () => ({ Authorization: `Bearer ${adminToken}` });
const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
const api = (path: string) => `/api/v1${path}`;
const T0 = Date.UTC(2091, 0, 1);
const at = (minutes: number) => new Date(T0 + minutes * 60_000);
const pyqAttempt = (userId: string, name: string, minutes: number, outcome: 'wrong' | 'right' | 'skip') =>
  prisma.questionAttempt.create({ data: { userId, pyqQuestionId: pyq[name]!.id, selectedOptionId: outcome === 'skip' ? null : outcome === 'wrong' ? pyq[name]!.wrong : pyq[name]!.right, isCorrect: outcome === 'skip' ? null : outcome === 'right', createdAt: at(minutes) } });
const caAttempt = (userId: string, name: string, minutes: number, outcome: 'wrong' | 'right' | 'skip') =>
  prisma.newsQuestionAttempt.create({ data: { userId, newsQuestionId: ca[name]!, selectedLabel: outcome === 'skip' ? null : outcome === 'wrong' ? 'A' : 'B', isCorrect: outcome === 'skip' ? null : outcome === 'right', createdAt: at(minutes) } });
const resetAttempts = async () => { await prisma.questionAttempt.deleteMany({ where: { userId: { in: [studentA.id, studentB.id] } } }); await prisma.newsQuestionAttempt.deleteMany({ where: { userId: { in: [studentA.id, studentB.id] } } }); };
const get = (token: string | null, query = '') => { const r = request(app).get(api(`/practice/mistakes${query ? `?${query}` : ''}`)); return token ? r.set(bearer(token)) : r; };
type Body = { total: number; items: { kind: string; outcome: string; lastAttemptAt: string; wrongCount: number; attemptCount: number; question: { id: string } & Record<string, unknown> }[]; nextCursor: string | null; truncated: boolean };
const list = async (query = '', token = studentA.token) => { const r = await get(token, query); expect(r.status).toBe(200); return r.body.data as Body; };
const keysOf = (value: unknown, found = new Set<string>()): Set<string> => {
  if (Array.isArray(value)) value.forEach((entry) => keysOf(entry, found));
  else if (value && typeof value === 'object') for (const [key, entry] of Object.entries(value)) { found.add(key); keysOf(entry, found); }
  return found;
};

describe('GET /practice/mistakes', () => {
  beforeAll(async () => {
    examinationId = (await prisma.examination.findUniqueOrThrow({ where: { code: 'UPPCS' } })).id;
    const mkUser = async (label: string, role: 'ADMIN' | 'STUDENT') => {
      const user = await prisma.user.create({ data: { email: `${label}-${suffix}@example.com`, name: `Mistakes ${label}`, passwordHash: await bcrypt.hash(password, 4), role } });
      const token = (await request(app).post(api('/auth/login')).send({ email: user.email, password })).body.data.token as string;
      return { id: user.id, token };
    };
    const admin = await mkUser('admin', 'ADMIN'); adminId = admin.id; adminToken = admin.token;
    studentA = await mkUser('a', 'STUDENT'); studentB = await mkUser('b', 'STUDENT');
    const subject = await request(app).post(api('/admin/subjects')).set(asAdmin()).send({ nameEn: `Mistakes Subject ${suffix}` }); subjectId = subject.body.data.id;
    const other = await request(app).post(api('/admin/subjects')).set(asAdmin()).send({ nameEn: `Mistakes Other ${suffix}` }); otherSubjectId = other.body.data.id;
    const makePyq = async (name: string, subject: string, publish: boolean) => {
      const res = await request(app).post(api('/admin/pyqs')).set(asAdmin()).send({ examinationId, year: 2091, paperName, subjectId: subject, questionEn: `Mistakes ${name} ${suffix}`, explanationEn: `Explanation ${name} ${suffix}`, structuredData: { marker: `structured ${suffix}` }, options: [{ label: 'A', textEn: 'one' }, { label: 'B', textEn: 'two' }], correctLabel: 'B' });
      expect(res.status).toBe(201);
      if (publish) expect((await request(app).post(api(`/admin/pyqs/${res.body.data.id}/publish`)).set(asAdmin())).status).toBe(200);
      const options = await prisma.questionOption.findMany({ where: { questionId: res.body.data.id } });
      pyq[name] = { id: res.body.data.id, wrong: options.find((o) => o.label === 'A')!.id, right: options.find((o) => o.label === 'B')!.id };
    };
    for (const name of ['p1', 'p2', 'p3', 'p4']) await makePyq(name, subjectId, true);
    await makePyq('pOther', otherSubjectId, true);
    await makePyq('pDraft', subjectId, false);
    const makeArticle = async (label: string, publish: boolean) => {
      const res = await request(app).post(api('/admin/news')).set(asAdmin()).send({ headlineEn: `Mistakes article ${label} ${suffix}`, summaryEn: 'Summary', contentEn: 'Content', sourceName: 'Mistakes source', publishedAt: '2031-04-15T00:00:00.000Z' });
      expect(res.status).toBe(201);
      if (publish) expect((await request(app).post(api(`/admin/news/${res.body.data.id}/publish`)).set(asAdmin())).status).toBe(200);
      return res.body.data.id as string;
    };
    articleId = await makeArticle('live', true); draftArticleId = await makeArticle('draft', false);
    const makeCa = async (name: string, article: string) => { ca[name] = (await prisma.newsPracticeQuestion.create({ data: { currentAffairId: article, format: 'SINGLE_CORRECT', questionEn: `CA ${name} ${suffix}`, options: [{ label: 'A', textEn: 'one' }, { label: 'B', textEn: 'two' }], correctLabel: 'B', explanationEn: `CA explanation ${name} ${suffix}`, published: true } })).id; };
    await makeCa('c1', articleId); await makeCa('c2', articleId); await makeCa('cDraftArticle', draftArticleId);
  });
  afterAll(async () => {
    await resetAttempts();
    await prisma.currentAffair.deleteMany({ where: { id: { in: [articleId, draftArticleId] } } });
    await prisma.pYQQuestion.deleteMany({ where: { id: { in: Object.values(pyq).map((q) => q.id) } } });
    await prisma.pYQPaper.deleteMany({ where: { paperName } });
    await prisma.subject.deleteMany({ where: { id: { in: [subjectId, otherSubjectId] } } });
    await prisma.user.deleteMany({ where: { id: { in: [adminId, studentA.id, studentB.id] } } });
    await prisma.$disconnect();
  });

  describe('access and validation', () => {
    it('requires a signed-in user', async () => { expect((await get(null)).status).toBe(401); expect((await get('not-a-token')).status).toBe(401); });
    it('rejects malformed filters, limits and cursors with 400', async () => {
      for (const query of ['kind=XX', 'outcome=maybe', 'subjectId=nope', 'limit=0', 'limit=51', 'limit=abc', 'cursor=garbage', `cursor=${'a'.repeat(301)}`]) expect((await get(studentA.token, query)).status, query).toBe(400);
    });
    it('returns an empty list for a user with no attempts', async () => { await resetAttempts(); expect(await list()).toEqual({ total: 0, items: [], nextCursor: null, truncated: false }); });
  });

  describe('what counts as a mistake', () => {
    it('lists past and current-affairs questions whose latest attempt was wrong or skipped, newest first, with counts', async () => {
      await resetAttempts();
      await pyqAttempt(studentA.id, 'p1', 1, 'wrong'); await pyqAttempt(studentA.id, 'p1', 5, 'wrong');
      await pyqAttempt(studentA.id, 'p2', 2, 'skip');
      await pyqAttempt(studentA.id, 'p3', 3, 'wrong'); await pyqAttempt(studentA.id, 'p3', 4, 'right');
      await pyqAttempt(studentA.id, 'p4', 1, 'right'); await pyqAttempt(studentA.id, 'p4', 6, 'wrong');
      await caAttempt(studentA.id, 'c1', 7, 'wrong'); await caAttempt(studentA.id, 'c2', 8, 'skip');
      const body = await list();
      expect(body.truncated).toBe(false); expect(body.total).toBe(5); expect(body.nextCursor).toBeNull();
      expect(body.items.map((i) => [i.kind, i.question.id, i.outcome, i.wrongCount, i.attemptCount])).toEqual([
        ['CA', ca.c2, 'skipped', 0, 1], ['CA', ca.c1, 'wrong', 1, 1], ['PYQ', pyq.p4!.id, 'wrong', 1, 2], ['PYQ', pyq.p1!.id, 'wrong', 2, 2], ['PYQ', pyq.p2!.id, 'skipped', 0, 1]]);
      expect(body.items[0]!.lastAttemptAt).toBe(at(8).toISOString());
    });
    it('drops a question once its latest attempt is right (p3) and keeps one answered right before it was wrong (p4)', async () => {
      const ids = (await list()).items.map((i) => i.question.id);
      expect(ids).not.toContain(pyq.p3!.id); expect(ids).toContain(pyq.p4!.id);
    });
    it('does not count an answer that could not be scored', async () => {
      await resetAttempts();
      await prisma.questionAttempt.create({ data: { userId: studentA.id, pyqQuestionId: pyq.p1!.id, selectedOptionId: pyq.p1!.wrong, isCorrect: null, createdAt: at(1) } });
      expect((await list()).total).toBe(0);
    });
    it('shows only the signed-in user\'s own mistakes', async () => {
      await resetAttempts();
      await pyqAttempt(studentA.id, 'p1', 1, 'wrong'); await pyqAttempt(studentB.id, 'p2', 2, 'wrong'); await caAttempt(studentB.id, 'c1', 3, 'skip');
      expect((await list('', studentA.token)).items.map((i) => i.question.id)).toEqual([pyq.p1!.id]);
      expect((await list('', studentB.token)).items.map((i) => i.question.id)).toEqual([ca.c1, pyq.p2!.id]);
      expect((await get(studentA.token, `userId=${studentB.id}`)).body.data.total).toBe(1);
    });
    it('leaves out questions a student can no longer practise (draft question, question of an unpublished article)', async () => {
      await resetAttempts();
      await pyqAttempt(studentA.id, 'pDraft', 1, 'wrong'); await caAttempt(studentA.id, 'cDraftArticle', 2, 'wrong'); await pyqAttempt(studentA.id, 'p1', 3, 'wrong');
      const body = await list();
      expect(body.items.map((i) => i.question.id)).toEqual([pyq.p1!.id]); expect(body.total).toBe(1);
      await prisma.pYQQuestion.update({ where: { id: pyq.p1!.id }, data: { format: 'DESCRIPTIVE' } });
      try { expect((await list()).total).toBe(0); } finally { await prisma.pYQQuestion.update({ where: { id: pyq.p1!.id }, data: { format: 'SINGLE_CORRECT' } }); }
    });
  });

  describe('filters', () => {
    it('filters by kind, outcome and subject', async () => {
      await resetAttempts();
      await pyqAttempt(studentA.id, 'p1', 1, 'wrong'); await pyqAttempt(studentA.id, 'p2', 2, 'skip'); await pyqAttempt(studentA.id, 'pOther', 3, 'wrong');
      await caAttempt(studentA.id, 'c1', 4, 'wrong'); await caAttempt(studentA.id, 'c2', 5, 'skip');
      expect((await list('kind=PYQ')).items.map((i) => i.kind)).toEqual(['PYQ', 'PYQ', 'PYQ']);
      expect((await list('kind=CA')).total).toBe(2);
      expect((await list('outcome=skipped')).items.map((i) => i.question.id)).toEqual([ca.c2, pyq.p2!.id]);
      expect((await list('outcome=wrong&kind=CA')).items.map((i) => i.question.id)).toEqual([ca.c1]);
      expect((await list(`subjectId=${otherSubjectId}`)).items.map((i) => i.question.id)).toEqual([pyq.pOther!.id]);
      expect((await list(`subjectId=${subjectId}&kind=PYQ`)).total).toBe(2);
    });
  });

  describe('paging', () => {
    it('pages through everything exactly once, including ties on the same instant', async () => {
      await resetAttempts();
      await pyqAttempt(studentA.id, 'p1', 5, 'wrong'); await pyqAttempt(studentA.id, 'p2', 5, 'wrong'); await pyqAttempt(studentA.id, 'p3', 5, 'skip');
      await caAttempt(studentA.id, 'c1', 5, 'wrong'); await caAttempt(studentA.id, 'c2', 2, 'wrong');
      const all = (await list('limit=50')).items.map((i) => i.question.id);
      expect(all).toHaveLength(5);
      for (const size of [1, 2, 3]) {
        const seen: string[] = []; let cursor: string | null = null;
        for (let guard = 0; guard < 10; guard++) {
          const page: Body = await list(`limit=${size}${cursor ? `&cursor=${cursor}` : ''}`);
          expect(page.total).toBe(5); expect(page.items.length).toBeLessThanOrEqual(size);
          seen.push(...page.items.map((i) => i.question.id)); cursor = page.nextCursor; if (!cursor) break;
        }
        expect(seen, `limit ${size}`).toEqual(all);
      }
    });
    it('defaults to 20 per page and has no cursor when everything fits', async () => { const body = await list(); expect(body.items).toHaveLength(5); expect(body.nextCursor).toBeNull(); });
  });

  describe('what students may see', () => {
    it('returns only the shared practice view of each question: no answer key, explanation or internal field', async () => {
      await resetAttempts();
      await pyqAttempt(studentA.id, 'p1', 1, 'wrong'); await caAttempt(studentA.id, 'c1', 2, 'wrong');
      const body = await list();
      expect(body.items.map((i) => Object.keys(i).sort())).toEqual([['attemptCount', 'kind', 'lastAttemptAt', 'outcome', 'question', 'wrongCount'], ['attemptCount', 'kind', 'lastAttemptAt', 'outcome', 'question', 'wrongCount']]);
      const [caItem, pyqItem] = body.items;
      expect(Object.keys(pyqItem!.question).sort()).toEqual(['format', 'id', 'kind', 'options', 'paper', 'questionEn', 'subject']);
      expect(Object.keys(caItem!.question).sort()).toEqual(['article', 'format', 'id', 'kind', 'options', 'paper', 'questionEn', 'subject']);
      const text = JSON.stringify(body);
      for (const forbidden of ['correctOptionId', 'correctLabel', 'isCorrect', 'explanationEn', 'sourceText', 'structuredData', 'reviewer', 'reviewedBy', 'aiModel', 'aiProvider', 'selectedOptionId', 'userId', suffix.replace('mistakes-', 'structured mistakes-')]) expect(text, forbidden).not.toContain(forbidden);
      expect([...keysOf(body)].filter((key) => /^(correct|explanation|source|structured|reviewer|ai[A-Z]|isCorrect|selected|userId)/.test(key))).toEqual([]);
    });
  });

  describe('very long histories (cap)', () => {
    const distinctWrongCa = async (count: number) => { // `count` newest-last attempts on two questions, alternating, so row count is exact
      for (let i = 0; i < count; i++) await caAttempt(studentA.id, i % 2 ? 'c1' : 'c2', 100 + i, 'wrong');
    };
    const run = (cap: number) => loadMistakes(studentA.id, { limit: 50 }, { cap });
    it('is not truncated when the history is exactly the cap, and uses every row', async () => {
      await resetAttempts(); await distinctWrongCa(6);
      const body = await run(6); expect(body.truncated).toBe(false); expect(body.items.map((i) => i.attemptCount).sort()).toEqual([3, 3]);
    });
    it('is truncated when one more row exists, and the oldest row is not used', async () => {
      await resetAttempts(); await distinctWrongCa(7);
      const body = await run(6); expect(body.truncated).toBe(true);
      expect(body.items.reduce((sum, i) => sum + i.attemptCount, 0)).toBe(6);
    });
    it('is truncated when only one of the two tables overflows, and not when both are exactly full', async () => {
      await resetAttempts();
      await pyqAttempt(studentA.id, 'p1', 1, 'wrong'); await pyqAttempt(studentA.id, 'p1', 2, 'wrong'); await pyqAttempt(studentA.id, 'p1', 3, 'wrong');
      await caAttempt(studentA.id, 'c1', 1, 'wrong');
      expect((await run(2)).truncated).toBe(true);
      await resetAttempts();
      await pyqAttempt(studentA.id, 'p1', 1, 'wrong'); await pyqAttempt(studentA.id, 'p1', 2, 'wrong'); await caAttempt(studentA.id, 'c1', 1, 'wrong'); await caAttempt(studentA.id, 'c1', 2, 'wrong');
      expect((await run(2)).truncated).toBe(false);
    });
    it('keeps the correct status of a question whose newest attempts are inside the window when older ones are cut', async () => {
      await resetAttempts();
      await pyqAttempt(studentA.id, 'p1', 1, 'wrong'); // oldest: cut off by the window
      await pyqAttempt(studentA.id, 'p1', 2, 'right'); await pyqAttempt(studentA.id, 'p2', 3, 'wrong');
      const body = await run(2); expect(body.truncated).toBe(true);
      expect(body.items.map((i) => i.question.id)).toEqual([pyq.p2!.id]);
    });
    it('does not truncate in the endpoint for an ordinary history', async () => { await resetAttempts(); await distinctWrongCa(4); expect((await list()).truncated).toBe(false); });
  });
});
