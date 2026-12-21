import bcrypt from 'bcryptjs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { prisma } from './lib/prisma';
import { app } from './server';
import { loadAttemptRows } from './modules/practice/attemptRows';
import { buildProgress } from './modules/practice/progress';

/**
 * B6.4: the Progress figures come from the student's whole answer history. This file pins what the loader returns for a small history,
 * and shows what the old fixed read cap does to a larger one (it drops the OLDEST answers, so a later retry starts to look like the
 * first answer). `reference` reads every row with the same joins, so it is the answer the loader must give.
 */
const suffix = `hist-${Date.now()}`;
const password = 'history-pass-123';
const api = (path: string) => `/api/v1${path}`;
let userId = ''; let token = '';
const ids = { subject: '', paper: '', article: '' };
const pyqQuestions: { id: string; options: string[] }[] = []; const newsQuestions: string[] = [];
const day = (n: number, minute = 0) => new Date(Date.UTC(2033, 0, 1 + n, 10, minute));

async function reference(user: string) {
  const [pyq, news] = await Promise.all([
    prisma.questionAttempt.findMany({ where: { userId: user }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], select: { id: true, createdAt: true, mode: true, isCorrect: true, selectedOptionId: true, points: true, pyqQuestion: { select: { id: true, questionEn: true, questionNumber: true, subject: { select: { nameEn: true } }, paper: { select: { id: true, paperName: true, year: true, marksPerQuestion: true, negativeMarks: true } } } } } }),
    prisma.newsQuestionAttempt.findMany({ where: { userId: user }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], select: { id: true, createdAt: true, selectedLabel: true, isCorrect: true, points: true, newsQuestion: { select: { id: true, questionEn: true, currentAffair: { select: { id: true, publishedAt: true, subjects: { select: { subject: { select: { id: true, nameEn: true } } } } } } } } } }),
  ]);
  return { pyq, news };
}

describe('attempt history loading', () => {
  beforeAll(async () => {
    const user = await prisma.user.create({ data: { email: `u-${suffix}@example.com`, name: 'History', passwordHash: await bcrypt.hash(password, 4), role: 'STUDENT' } });
    userId = user.id; token = (await request(app).post(api('/auth/login')).send({ email: user.email, password })).body.data.token as string;
    const examination = await prisma.examination.findUniqueOrThrow({ where: { code: 'UPPCS' } });
    ids.subject = (await prisma.subject.create({ data: { nameEn: `History ${suffix}` } })).id;
    ids.paper = (await prisma.pYQPaper.create({ data: { examinationId: examination.id, year: 2086, paperName: `History paper ${suffix}`, stage: 'PRELIMS' } })).id;
    for (const n of [1, 2, 3]) {
      const q = await prisma.pYQQuestion.create({ data: { paperId: ids.paper, questionNumber: n, subjectId: ids.subject, questionEn: `History Q${n} ${suffix}`, format: 'SINGLE_CORRECT', verificationStatus: 'VERIFIED', publicationStatus: 'PUBLISHED', options: { create: [{ label: 'A', textEn: 'A' }, { label: 'B', textEn: 'B' }] } }, include: { options: { orderBy: { label: 'asc' } } } });
      await prisma.pYQQuestion.update({ where: { id: q.id }, data: { correctOptionId: q.options[0].id } });
      pyqQuestions.push({ id: q.id, options: q.options.map((o) => o.id) });
    }
    const article = await prisma.currentAffair.create({ data: { headlineEn: `History ${suffix}`, summaryEn: 'S', contentEn: 'C', sourceName: 'src', publishedAt: day(0), status: 'VERIFIED', publicationStatus: 'PUBLISHED' } });
    ids.article = article.id; await prisma.currentAffairSubject.create({ data: { currentAffairId: article.id, subjectId: ids.subject } });
    for (const n of [1, 2]) newsQuestions.push((await prisma.newsPracticeQuestion.create({ data: { currentAffairId: article.id, format: 'SINGLE_CORRECT', questionEn: `History N${n} ${suffix}`, options: [{ label: 'A', textEn: 'one' }, { label: 'B', textEn: 'two' }], correctLabel: 'A', explanationEn: 'e', published: true } })).id);
    // 23 past-question answers: three questions each tried many times, WRONG first and RIGHT later, in groups that share a timestamp
    // (so a page boundary can fall between rows with the same time). Only the first answer to a question counts.
    const pyqRows = Array.from({ length: 23 }, (_, i) => {
      const q = pyqQuestions[i % 3]; const first = i < 3;
      return { userId, pyqQuestionId: q.id, selectedOptionId: first ? q.options[1] : q.options[0], isCorrect: !first, mode: 'PRACTICE' as const, points: first ? 0 : 1, createdAt: day(Math.floor(i / 4), i % 4 === 0 ? 0 : 1) };
    });
    await prisma.questionAttempt.createMany({ data: pyqRows });
    const newsRows = Array.from({ length: 9 }, (_, i) => ({ userId, newsQuestionId: newsQuestions[i % 2], selectedLabel: i < 2 ? 'B' : 'A', isCorrect: i >= 2, points: i >= 2 ? 1 : 0, createdAt: day(i < 2 ? 0 : 1 + Math.floor((i - 2) / 3), 5) }));  // the two wrong first answers come first; later answers share timestamps
    await prisma.newsQuestionAttempt.createMany({ data: newsRows });
  });
  afterAll(async () => {
    await prisma.user.deleteMany({ where: { id: userId } });
    await prisma.currentAffair.deleteMany({ where: { id: ids.article } });
    await prisma.pYQPaper.deleteMany({ where: { id: ids.paper } });
    await prisma.subject.deleteMany({ where: { id: ids.subject } });
    await prisma.$disconnect();
  });
  const progress = async () => (await request(app).get(api('/practice/progress?tzOffset=0')).set({ Authorization: `Bearer ${token}` })).body.data;

  it('returns every row of a small history, newest first, as past-question and current-affairs rows', async () => {
    const rows = await loadAttemptRows(userId);
    const { pyq, news } = await reference(userId);
    expect(rows).toHaveLength(pyq.length + news.length); expect(rows).toHaveLength(32);
    const sorted = (list: { id: string }[]) => list.map((r) => r.id).sort();
    expect(sorted(rows.slice(0, pyq.length))).toEqual(sorted(pyq)); expect(sorted(rows.slice(pyq.length))).toEqual(sorted(news));
    for (const part of [rows.slice(0, pyq.length), rows.slice(pyq.length)]) part.slice(1).forEach((row, i) => expect(row.createdAt.getTime()).toBeLessThanOrEqual(part[i].createdAt.getTime()));
    expect(rows.slice(pyq.length).every((r) => r.pyqQuestion.id.startsWith('ca:') && r.pyqQuestion.subject?.nameEn === `History ${suffix}`)).toBe(true);
  });
  it('counts each question once, on its first answer, in the Progress figures', async () => {
    const body = await progress();
    // 3 past questions (first answer wrong) and 2 current-affairs questions (first answer wrong)
    expect(body.totals).toMatchObject({ attempted: 5, correct: 0, wrong: 5 }); expect(body.repeats).toBe(27);
    expect(body.bySubject.find((s: { subject: string }) => s.subject === `History ${suffix}`)).toMatchObject({ attempted: 5, wrong: 5 });
    expect(body).not.toHaveProperty('truncated');
  });
  it('drops the oldest answers when the read cap is lower than the history, so a retry starts to look like the first answer', async () => {
    const full = buildProgress(await loadAttemptRows(userId), 0);
    const capped = buildProgress(await loadAttemptRows(userId, { cap: 12 }), 0);
    expect(full.totals.correct).toBe(0);
    expect(capped.totals.correct).toBeGreaterThan(0);        // the wrong first answers were dropped: later right answers now count
    expect(capped.repeats).toBeLessThan(full.repeats);
  });
});
