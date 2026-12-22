import bcrypt from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { prisma } from './lib/prisma';
import { app } from './server';

const suffix = `lrn-${Date.now()}`;
const password = 'learning-password-123';
const api = (path: string) => `/api/v1/admin/insights${path}`;
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
let adminToken = ''; let studentToken = ''; let adminId = ''; let paperId = ''; let articleId = '';
const userIds: string[] = []; const subjectIds: string[] = [];
const at = new Date(Date.now() - 10 * 86_400_000);
const learning = async (window = 30) => (await request(app).get(api(`/learning?window=${window}`)).set(auth(adminToken))).body.data;
const line = (data: { subjectAccuracy: { subject: string }[] }, name: string) => data.subjectAccuracy.find((row) => row.subject === name) as Record<string, unknown> | undefined;

describe('admin learning insights', () => {
  beforeAll(async () => {
    const passwordHash = await bcrypt.hash(password, 4);
    adminId = (await prisma.user.create({ data: { email: `adm-${suffix}@example.com`, name: 'Learning Admin', passwordHash, role: 'ADMIN' } })).id; userIds.push(adminId);
    const students = await Promise.all(Array.from({ length: 6 }, (_, i) => prisma.user.create({ data: { email: `s${i}-${suffix}@example.com`, name: `Learner ${i}`, passwordHash } })));
    userIds.push(...students.map((s) => s.id));
    adminToken = (await request(app).post('/api/v1/auth/login').send({ email: `adm-${suffix}@example.com`, password })).body.data.token;
    studentToken = (await request(app).post('/api/v1/auth/login').send({ email: `s0-${suffix}@example.com`, password })).body.data.token;
    const [big, small, first, second] = await Promise.all([`Big ${suffix}`, `Small ${suffix}`, `AAA ${suffix}`, `BBB ${suffix}`].map((nameEn) => prisma.subject.create({ data: { nameEn } })));
    subjectIds.push(big!.id, small!.id, first!.id, second!.id);
    const exam = await prisma.examination.findUniqueOrThrow({ where: { code: 'UPPCS' } });
    paperId = (await prisma.pYQPaper.create({ data: { examinationId: exam.id, year: 2092, paperName: `Learning paper ${suffix}` } })).id;
    const qBig = await prisma.pYQQuestion.create({ data: { paperId, subjectId: big!.id, questionEn: 'big' } });
    const qSmall = await prisma.pYQQuestion.create({ data: { paperId, subjectId: small!.id, questionEn: 'small' } });
    // Six students answer the "big" question: 4 right, 2 wrong. Student 0 then tries again (a repeat that must not count), student 5 only skips once.
    const opt = () => randomUUID();
    await prisma.questionAttempt.createMany({ data: students.slice(0, 5).map((s, i) => ({ userId: s.id, pyqQuestionId: qBig.id, selectedOptionId: opt(), isCorrect: i < 3, createdAt: at })) });
    await prisma.questionAttempt.create({ data: { userId: students[5]!.id, pyqQuestionId: qBig.id, selectedOptionId: opt(), isCorrect: true, createdAt: at } });
    await prisma.questionAttempt.create({ data: { userId: students[0]!.id, pyqQuestionId: qBig.id, selectedOptionId: opt(), isCorrect: false, createdAt: new Date(at.getTime() + 60_000) } });
    await prisma.questionAttempt.create({ data: { userId: students[4]!.id, pyqQuestionId: qBig.id, selectedOptionId: null, isCorrect: null, createdAt: new Date(at.getTime() + 120_000) } });
    // Only four students answer the "small" question: withheld.
    await prisma.questionAttempt.createMany({ data: students.slice(0, 4).map((s) => ({ userId: s.id, pyqQuestionId: qSmall.id, selectedOptionId: opt(), isCorrect: true, createdAt: at })) });
    // A current-affairs question on an article tagged BBB then AAA: it counts toward AAA only. Five students, all right.
    articleId = (await prisma.currentAffair.create({ data: { headlineEn: `Learning article ${suffix}`, summaryEn: 's', contentEn: 'c', sourceName: 'Learning test', publishedAt: new Date(), subjects: { create: [{ subjectId: second!.id }, { subjectId: first!.id }] } } })).id;
    const nq = await prisma.newsPracticeQuestion.create({ data: { currentAffairId: articleId, format: 'SINGLE_CORRECT', questionEn: 'q', options: [], correctLabel: 'A', explanationEn: 'e' } });
    await prisma.newsQuestionAttempt.createMany({ data: students.slice(0, 5).map((s) => ({ userId: s.id, newsQuestionId: nq.id, selectedLabel: 'A', isCorrect: true, createdAt: at })) });
    // An administrator's answer must never count.
    await prisma.questionAttempt.create({ data: { userId: adminId, pyqQuestionId: qBig.id, selectedOptionId: opt(), isCorrect: false, createdAt: at } });
  });
  afterAll(async () => {
    await prisma.currentAffair.deleteMany({ where: { id: articleId } });
    await prisma.pYQQuestion.deleteMany({ where: { paperId } });
    await prisma.pYQPaper.deleteMany({ where: { id: paperId } });
    await prisma.subject.deleteMany({ where: { id: { in: subjectIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await prisma.$disconnect();
  });

  it('is closed to visitors (401) and students (403) and refuses a bad window (400)', async () => {
    expect((await request(app).get(api('/learning'))).status).toBe(401);
    expect((await request(app).get(api('/learning')).set(auth(studentToken))).status).toBe(403);
    for (const bad of ['0', '91', 'x', '1.5']) expect((await request(app).get(api(`/learning?window=${bad}`)).set(auth(adminToken))).status, bad).toBe(400);
  });

  it('counts only each student\'s first answer, drops skips and administrators, and shows a subject with 5 or more students', async () => {
    const row = line(await learning(), `Big ${suffix}`)!;
    expect(row).toMatchObject({ withheld: false, students: 6, scored: 6, correct: 4, wrong: 2, accuracyPercent: 67 });
  });

  it('withholds a subject with fewer than 5 students: name only, no counts', async () => {
    expect(line(await learning(), `Small ${suffix}`)).toEqual({ subject: `Small ${suffix}`, withheld: true, students: null, scored: null, correct: null, wrong: null, accuracyPercent: null });
  });

  it('counts a current-affairs answer under the article\'s alphabetically first subject only', async () => {
    const data = await learning();
    expect(line(data, `AAA ${suffix}`)).toMatchObject({ withheld: false, students: 5, scored: 5, correct: 5, wrong: 0, accuracyPercent: 100 });
    expect(line(data, `BBB ${suffix}`)).toBeUndefined();
  });

  it('splits answers by where they were saved', async () => {
    const { modeSplit } = await learning();
    expect(modeSplit.pyqPractice).toBeGreaterThanOrEqual(11); // 6 + 1 + 1 + 4 student rows we created; the admin row is excluded
    expect(modeSplit.currentAffairsPractice).toBeGreaterThanOrEqual(5);
    for (const value of Object.values(modeSplit)) expect(Number.isInteger(value) && (value as number) >= 0).toBe(true);
  });

  it('never shows a bucket or cohort under 5 students', async () => {
    const data = await learning(90);
    expect(data.distribution.studentsAnswering).toBeGreaterThanOrEqual(6);
    expect(data.distribution.buckets.map((b: { key: string }) => b.key)).toEqual(['b1', 'b2', 'b3', 'b4']);
    for (const bucket of data.distribution.buckets) expect(bucket.withheld ? bucket.students === null : bucket.students >= 5).toBe(true);
    for (const cohort of data.cohorts) {
      if (cohort.status === 'ok') expect(cohort.signedUp).toBeGreaterThanOrEqual(5);
      else expect(cohort.answeredLater).toBeNull();
      if (cohort.status === 'withheld') expect(cohort.signedUp).toBeNull();
    }
    expect(data.cohorts.at(-1)?.status).toBe('too_recent'); // this week's sign-ups (the six created above) cannot have a later week yet
  });

  it('states its rules and returns no names, e-mail, ids or answer keys', async () => {
    const data = await learning();
    expect(data.minGroup).toBe(5); expect(data.timeZone).toBe('Asia/Kolkata');
    for (const key of ['modeSplit', 'distribution', 'subjectAccuracy', 'cohorts']) expect(typeof data.definitions[key]).toBe('string');
    const text = JSON.stringify(data);
    for (const forbidden of ['@example.com', 'Learner ', 'passwordHash', 'correctOptionId', 'correctLabel', 'sourceText', 'userId', 'selectedOptionId']) expect(text).not.toContain(forbidden);
  });
});
