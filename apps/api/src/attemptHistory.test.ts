import bcrypt from 'bcryptjs';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { prisma } from './lib/prisma';
import { app } from './server';
import { loadAttemptRows as realLoad } from './modules/practice/attemptRows';
import { buildProgress } from './modules/practice/progress';

/**
 * B6.4: the Progress figures come from the student's whole answer history. This file pins what the loader returns for a small history,
 * and shows what the old fixed read cap does to a larger one (it drops the OLDEST answers, so a later retry starts to look like the
 * first answer). `reference` reads every row with the same joins, so it is the answer the loader must give.
 */
/** Lets one test lower the ceiling the HTTP route uses, to show what a student sees when it is reached. */
const route = vi.hoisted(() => ({ maxRows: undefined as number | undefined }));
vi.mock('./modules/practice/attemptRows', async (importActual) => {
  const actual = await importActual<typeof import('./modules/practice/attemptRows')>();
  return { ...actual, loadAttemptRows: (userId: string, options = {}) => actual.loadAttemptRows(userId, { ...options, ...(route.maxRows === undefined ? {} : { maxRows: route.maxRows }) }) };
});
const loadAttemptRows = realLoad;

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
      const q = await prisma.pYQQuestion.create({ data: { paperId: ids.paper, questionNumber: n, subjectId: ids.subject, questionEn: `History Q${n} ${suffix}`, format: 'SINGLE_CORRECT', verificationStatus: 'DRAFT', publicationStatus: 'DRAFT', options: { create: [{ label: 'A', textEn: 'A' }, { label: 'B', textEn: 'B' }] } }, include: { options: { orderBy: { label: 'asc' } } } });  // drafts: the loader does not need them published, and drafts stay out of the shared practice pool other suites read
      await prisma.pYQQuestion.update({ where: { id: q.id }, data: { correctOptionId: q.options[0].id } });
      pyqQuestions.push({ id: q.id, options: q.options.map((o) => o.id) });
    }
    const article = await prisma.currentAffair.create({ data: { headlineEn: `History ${suffix}`, summaryEn: 'S', contentEn: 'C', sourceName: 'src', publishedAt: day(0), status: 'DRAFT', publicationStatus: 'DRAFT' } });
    ids.article = article.id; await prisma.currentAffairSubject.create({ data: { currentAffairId: article.id, subjectId: ids.subject } });
    for (const n of [1, 2]) newsQuestions.push((await prisma.newsPracticeQuestion.create({ data: { currentAffairId: article.id, format: 'SINGLE_CORRECT', questionEn: `History N${n} ${suffix}`, options: [{ label: 'A', textEn: 'one' }, { label: 'B', textEn: 'two' }], correctLabel: 'A', explanationEn: 'e', published: false } })).id);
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

  it('returns every row of a small history, newest first with the id as tie-break, as past-question and current-affairs rows', async () => {
    const { rows, truncated } = await loadAttemptRows(userId);
    const { pyq, news } = await reference(userId);
    expect(truncated).toBe(false); expect(rows).toHaveLength(32);
    expect(rows.slice(0, pyq.length).map((r) => r.id)).toEqual(pyq.map((r) => r.id));
    expect(rows.slice(pyq.length).map((r) => r.id)).toEqual(news.map((r) => r.id));
    expect(rows.slice(0, pyq.length)).toEqual(pyq);
    expect(rows.slice(pyq.length).every((r) => r.pyqQuestion.id.startsWith('ca:') && r.pyqQuestion.subject?.nameEn === `History ${suffix}`)).toBe(true);
  });
  it('counts each question once, on its first answer, in the Progress figures, with no truncated field', async () => {
    const body = await progress();
    // 3 past questions (first answer wrong) and 2 current-affairs questions (first answer wrong)
    expect(body.totals).toMatchObject({ attempted: 5, correct: 0, wrong: 5 }); expect(body.repeats).toBe(27);
    expect(body.bySubject.find((s: { subject: string }) => s.subject === `History ${suffix}`)).toMatchObject({ attempted: 5, wrong: 5 });
    expect(body).not.toHaveProperty('truncated');
  });
  it('gives the same rows and figures whatever the batch size, including batches that end between rows with the same time', async () => {
    const whole = await loadAttemptRows(userId); const figures = JSON.stringify(buildProgress(whole.rows, 0, new Date('2040-01-01T00:00:00Z')));
    for (const batchSize of [1, 2, 3, 4, 5, 7, 9, 22, 23, 24, 100]) {
      const paged = await loadAttemptRows(userId, { batchSize });
      expect(paged.truncated, `batch ${batchSize}`).toBe(false);
      expect(paged.rows.map((r) => r.id), `batch ${batchSize}`).toEqual(whole.rows.map((r) => r.id));
      expect(JSON.stringify(buildProgress(paged.rows, 0, new Date('2040-01-01T00:00:00Z'))), `batch ${batchSize}`).toBe(figures);
    }
  });
  it('reads a history of exactly the ceiling completely, and reports truncated only when an older answer exists', async () => {
    expect((await loadAttemptRows(userId, { maxRows: 23, batchSize: 5 })).truncated).toBe(false);     // 23 past answers fit exactly; 9 current-affairs answers are under it
    const over = await loadAttemptRows(userId, { maxRows: 22, batchSize: 5 });
    expect(over.truncated).toBe(true); expect(over.rows).toHaveLength(22 + 9);
    expect((await loadAttemptRows(userId, { maxRows: 9 })).truncated).toBe(true);
  });
  it('never returns figures from a cut-off history without saying so: at a lowered ceiling the figures differ and truncated is set', async () => {
    const full = buildProgress((await loadAttemptRows(userId)).rows, 0);
    const cut = await loadAttemptRows(userId, { maxRows: 12 });
    const capped = buildProgress(cut.rows, 0);
    expect(cut.truncated).toBe(true);
    expect(capped.totals.correct).toBeGreaterThan(full.totals.correct);      // the wrong first answers were cut: later right answers now count as first
    expect(capped.repeats).toBeLessThan(full.repeats);
  });
  it('adds truncated: true to the Progress response only when the ceiling is reached, leaving every other field as it was', async () => {
    const normal = await progress();
    route.maxRows = 12;
    try {
      const cut = await progress();
      expect(cut.truncated).toBe(true); expect(Object.keys(cut).filter((k) => k !== 'truncated').sort()).toEqual(Object.keys(normal).sort());
    } finally { route.maxRows = undefined; }
    expect(await progress()).toEqual(normal);
  });
});
