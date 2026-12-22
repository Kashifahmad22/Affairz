import bcrypt from 'bcryptjs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { prisma } from './lib/prisma';
import { app } from './server';

const suffix = `qst-${Date.now()}`;
const password = 'questions-password-123';
const base = '/api/v1/admin/insights/questions';
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
const SECRET = `SECRET-EXPLANATION-${suffix}`;
let adminToken = ''; let studentToken = ''; let adminId = ''; let paperId = ''; let articleId = '';
const userIds: string[] = []; let students: string[] = []; const q: Record<string, string> = {}; const n: Record<string, string> = {}; const opt: Record<string, Record<string, string>> = {};
type Row = Record<string, any>;

/** Every page of a list, by following the token. The suite shares a database, so a test looks for its own rows by name. */
async function all(path: string): Promise<{ rows: Row[]; first: Row }> {
  const rows: Row[] = []; let cursor = ''; let first: Row = {};
  for (let i = 0; i < 100; i++) {
    const res = await request(app).get(`${path}${path.includes('?') ? '&' : '?'}limit=100${cursor ? `&cursor=${cursor}` : ''}`).set(auth(adminToken));
    expect(res.status).toBe(200);
    if (i === 0) first = res.body.data;
    rows.push(...res.body.data.rows);
    cursor = res.body.meta.nextCursor ?? '';
    if (!cursor) break;
  }
  return { rows, first };
}
const mine = (rows: Row[]) => rows.filter((r) => r.paperName === `Questions paper ${suffix}`);
const byNumber = (rows: Row[], no: number) => mine(rows).find((r) => r.questionNumber === no);

describe('admin question performance', () => {
  beforeAll(async () => {
    const passwordHash = await bcrypt.hash(password, 4);
    adminId = (await prisma.user.create({ data: { email: `adm-${suffix}@example.com`, name: 'Questions Admin', passwordHash, role: 'ADMIN' } })).id;
    await prisma.user.createMany({ data: Array.from({ length: 22 }, (_, i) => ({ email: `s${i}-${suffix}@example.com`, name: `Q Student ${i}`, passwordHash })) });
    students = (await prisma.user.findMany({ where: { email: { endsWith: `-${suffix}@example.com` }, role: 'STUDENT' }, orderBy: { email: 'asc' }, select: { id: true } })).map((u) => u.id);
    userIds.push(adminId, ...students);
    adminToken = (await request(app).post('/api/v1/auth/login').send({ email: `adm-${suffix}@example.com`, password })).body.data.token;
    studentToken = (await request(app).post('/api/v1/auth/login').send({ email: `s0-${suffix}@example.com`, password })).body.data.token;
    const exam = await prisma.examination.findUniqueOrThrow({ where: { code: 'UPPCS' } });
    paperId = (await prisma.pYQPaper.create({ data: { examinationId: exam.id, year: 2091, paperName: `Questions paper ${suffix}` } })).id;
    const live = { verificationStatus: 'VERIFIED', publicationStatus: 'PUBLISHED' } as const;
    for (const [key, no] of [['hard', 1], ['skewed', 2], ['fine', 3], ['few', 4], ['never', 5], ['adminOnly', 6]] as const) {
      q[key] = (await prisma.pYQQuestion.create({ data: { paperId, questionNumber: no, questionEn: `Question ${key} ${suffix}`, explanationEn: SECRET, ...live } })).id;
      opt[key] = {};
      for (const label of ['A', 'B', 'C', 'D']) opt[key]![label] = (await prisma.questionOption.create({ data: { questionId: q[key]!, label, textEn: `Option ${label}` } })).id;
      await prisma.pYQQuestion.update({ where: { id: q[key]! }, data: { correctOptionId: opt[key]!.A } });
    }
    q.draft = (await prisma.pYQQuestion.create({ data: { paperId, questionNumber: 7, questionEn: 'draft', verificationStatus: 'DRAFT' } })).id;
    const answer = (key: string, i: number, label: string | null, mode: 'PRACTICE' | 'PYQ' = 'PRACTICE', at = new Date()) => ({ userId: students[i]!, pyqQuestionId: q[key]!, selectedOptionId: label ? opt[key]![label]! : null, isCorrect: label === null ? null : label === 'A', mode, createdAt: at });
    const rows = [];
    for (let i = 0; i < 22; i++) {
      rows.push(answer('hard', i, i < 2 ? 'A' : i < 19 ? 'B' : 'C'));            // 2 right, 17 B, 3 C
      rows.push(answer('skewed', i, i < 10 ? 'A' : i < 20 ? 'C' : 'D'));         // 10 right, 10 C, 2 D
      rows.push(answer('fine', i, i < 15 ? 'A' : ['B', 'C', 'D'][i % 3]!));      // 15 right, 7 spread
    }
    for (let i = 0; i < 4; i++) rows.push(answer('few', i, i === 0 ? null : 'B'));
    rows.push(answer('fine', 20, 'D', 'PRACTICE', new Date(Date.now() + 60_000)), answer('fine', 0, 'B', 'PRACTICE', new Date(Date.now() + 60_000))); // repeats: not counted
    rows.push({ ...answer('hard', 0, 'B'), userId: adminId, isCorrect: false });  // an administrator's answer never counts
    rows.push({ ...answer('adminOnly', 0, 'B'), userId: adminId, isCorrect: false });
    await prisma.questionAttempt.createMany({ data: rows });
    const live2 = { status: 'VERIFIED', publicationStatus: 'PUBLISHED', summaryEn: 's', contentEn: 'c', publishedAt: new Date() } as const;
    articleId = (await prisma.currentAffair.create({ data: { headlineEn: `Questions article ${suffix}`, sourceName: 'Questions test', ...live2 } })).id;
    const nq = { currentAffairId: articleId, format: 'SINGLE_CORRECT', questionEn: 'practice stem', options: [], correctLabel: 'C', explanationEn: SECRET } as const;
    n.hard = (await prisma.newsPracticeQuestion.create({ data: { ...nq, position: 0 } })).id;
    n.never = (await prisma.newsPracticeQuestion.create({ data: { ...nq, position: 1 } })).id;
    await prisma.newsQuestionAttempt.createMany({ data: students.map((s, i) => ({ userId: s, newsQuestionId: n.hard!, selectedLabel: i === 0 ? 'C' : 'B', isCorrect: i === 0 })) });
  });
  afterAll(async () => {
    await prisma.currentAffair.deleteMany({ where: { id: articleId } });
    await prisma.pYQQuestion.deleteMany({ where: { paperId } });
    await prisma.pYQPaper.deleteMany({ where: { id: paperId } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await prisma.$disconnect();
  });

  it('is closed to visitors (401) and students (403) and refuses bad input (400)', async () => {
    for (const path of [base, `${base}/never-attempted`]) {
      expect((await request(app).get(path)).status).toBe(401);
      expect((await request(app).get(path).set(auth(studentToken))).status).toBe(403);
      for (const bad of ['kind=x', 'limit=0', 'limit=101', 'limit=1.5', 'cursor=zz', 'cursor=MS41']) expect((await request(app).get(`${path}?${bad}`).set(auth(adminToken))).status, `${path} ${bad}`).toBe(400);
    }
    expect((await request(app).get(`${base}?sort=loudest`).set(auth(adminToken))).status).toBe(400);
  });

  it('ranks the most missed first and flags only the questions that meet the rule, naming the most chosen wrong option', async () => {
    const { rows, first } = await all(`${base}?kind=pyq&sort=missed`);
    expect(first).toMatchObject({ minScored: 20, minStudents: 5 });
    const hard = byNumber(rows, 1)!; const skewed = byNumber(rows, 2)!; const fine = byNumber(rows, 3)!;
    expect(hard).toMatchObject({ sample: 'ok', students: 22, right: 2, wrong: 20, accuracyPercent: 9, worthChecking: true, mostChosenWrong: { label: 'B', sharePercent: 85 } });
    expect(skewed).toMatchObject({ right: 10, wrong: 12, accuracyPercent: 45, worthChecking: true, mostChosenWrong: { label: 'C', sharePercent: 83 } });
    expect(fine).toMatchObject({ right: 15, wrong: 7, worthChecking: false, mostChosenWrong: null });
    expect(rows.indexOf(hard)).toBeLessThan(rows.indexOf(skewed));
    expect(rows.indexOf(skewed)).toBeLessThan(rows.indexOf(fine));
    expect(hard.answersSaved).toBe(22);     // the administrator's answer is not counted
    expect(fine.answersSaved).toBe(24);     // two repeats are saved but not counted
    expect(fine.right + fine.wrong).toBe(22);
  });

  it('withholds rates for a question with too few answers, and holds it back from the ranking', async () => {
    const missed = await all(`${base}?kind=pyq&sort=missed`);
    expect(byNumber(missed.rows, 4)).toBeUndefined();
    expect(missed.first.withheldForTooFewAnswers).toBeGreaterThanOrEqual(1);
    const { rows } = await all(`${base}?kind=pyq&sort=attempts`);
    expect(byNumber(rows, 4)).toMatchObject({ sample: 'too_few', answersSaved: 4, students: 4, right: null, wrong: null, skipped: null, accuracyPercent: null, worthChecking: false, mostChosenWrong: null });
    const attempts = rows.map((r) => r.answersSaved);
    expect([...attempts].sort((a, b) => b - a)).toEqual(attempts);
    expect(byNumber(rows, 6)).toBeUndefined(); // only an administrator answered it
  });

  it('lists only the worth-checking questions on request, and pages with an opaque token', async () => {
    const { rows } = await all(`${base}?kind=pyq&sort=worth-checking`);
    expect(rows.every((r) => r.worthChecking)).toBe(true);
    expect(mine(rows).map((r) => r.questionNumber).sort()).toEqual([1, 2]);
    const one = await request(app).get(`${base}?kind=pyq&sort=attempts&limit=1`).set(auth(adminToken));
    expect(one.body.data.rows).toHaveLength(1);
    expect(typeof one.body.meta.nextCursor).toBe('string');
    const two = await request(app).get(`${base}?kind=pyq&sort=attempts&limit=1&cursor=${one.body.meta.nextCursor}`).set(auth(adminToken));
    expect(two.body.data.rows[0].id).not.toBe(one.body.data.rows[0].id);
  });

  it('does the same for current-affairs practice questions', async () => {
    const { rows } = await all(`${base}?kind=practice&sort=missed`);
    const row = rows.find((r) => r.article === `Questions article ${suffix}`)!;
    expect(row).toMatchObject({ position: 1, sample: 'ok', right: 1, wrong: 21, accuracyPercent: 5, worthChecking: true, mostChosenWrong: { label: 'B', sharePercent: 100 } });
  });

  it('lists live questions no student has answered, with a count', async () => {
    const pyq = await all(`${base}/never-attempted?kind=pyq`);
    expect(pyq.first.total).toBeGreaterThanOrEqual(2);
    expect(mine(pyq.rows).map((r) => r.questionNumber).sort()).toEqual([5, 6]); // 6: only an administrator answered; the draft (7) is not live
    const practice = await all(`${base}/never-attempted?kind=practice`);
    expect(practice.rows.find((r) => r.article === `Questions article ${suffix}`)).toMatchObject({ position: 2 });
    expect(practice.rows.filter((r) => r.article === `Questions article ${suffix}`)).toHaveLength(1);
  });

  it('never carries an answer key, an explanation, a student or an e-mail address', async () => {
    const parts = await Promise.all([`${base}?kind=pyq&sort=attempts&limit=100`, `${base}?kind=practice&sort=attempts&limit=100`, `${base}/never-attempted?kind=pyq&limit=100`, `${base}/never-attempted?kind=practice&limit=100`].map(async (p) => JSON.stringify((await request(app).get(p).set(auth(adminToken))).body)));
    const text = parts.join('\n');
    for (const key of ['correctOptionId', 'correctLabel', 'explanationEn', 'sourceText', 'structuredData', 'aiMetadata', 'reviewedById', 'passwordHash', 'userId', 'email', 'selectedOptionId', 'selectedLabel', 'isCorrect']) expect(text, key).not.toContain(`"${key}"`);
    for (const secret of [SECRET, 'example.com', 'Q Student', 'Questions Admin']) expect(text, secret).not.toContain(secret);
  });
});
