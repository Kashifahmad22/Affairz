import bcrypt from 'bcryptjs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { prisma } from './lib/prisma';
import { app } from './server';

const suffix = `regression-${Date.now()}`;
const paperName = `Regression Paper ${suffix}`;
const password = 'regression-password-123';
let examinationId = '';
let adminId = '';
let studentId = '';
let adminToken = '';
let studentToken = '';
const newsIds: string[] = [];
const questionIds: string[] = [];
const sourceIds: string[] = [];

const asAdmin = () => ({ Authorization: `Bearer ${adminToken}` });
const asStudent = () => ({ Authorization: `Bearer ${studentToken}` });
const forbiddenPyqKeys = ['correctOptionId', 'structuredData', 'verificationStatus', 'publicationStatus'];

async function createNews(publish: boolean, extra: Record<string, unknown> = {}) {
  const response = await request(app).post('/api/v1/admin/news').set(asAdmin()).send({ headlineEn: `Regression news ${suffix}`, summaryEn: 'Summary', contentEn: 'Content', sourceName: 'Regression source', publishedAt: new Date().toISOString(), ...extra });
  expect(response.status).toBe(201);
  newsIds.push(response.body.data.id);
  if (publish) expect((await request(app).post(`/api/v1/admin/news/${response.body.data.id}/publish`).set(asAdmin())).status).toBe(200);
  return response.body.data as { id: string };
}

async function createQuestion(publish: boolean, extra: Record<string, unknown> = {}) {
  const response = await request(app).post('/api/v1/admin/pyqs').set(asAdmin()).send({ examinationId, year: 2096, paperName, questionEn: `Regression question ${suffix}`, structuredData: { hidden: true }, options: [{ label: 'A', textEn: 'Option A' }, { label: 'B', textEn: 'Option B' }], correctLabel: 'B', ...extra });
  expect(response.status).toBe(201);
  questionIds.push(response.body.data.id);
  if (publish) expect((await request(app).post(`/api/v1/admin/pyqs/${response.body.data.id}/publish`).set(asAdmin())).status).toBe(200);
  return response.body.data as { id: string; correctOptionId: string; options: { id: string; label: string }[] };
}

describe('phase 0 regressions', () => {
  beforeAll(async () => {
    examinationId = (await prisma.examination.findUniqueOrThrow({ where: { code: 'UPPCS' } })).id;
    const passwordHash = await bcrypt.hash(password, 4);
    adminId = (await prisma.user.create({ data: { email: `admin-${suffix}@example.com`, name: 'Regression Admin', passwordHash, role: 'ADMIN' } })).id;
    studentId = (await prisma.user.create({ data: { email: `student-${suffix}@example.com`, name: 'Regression Student', passwordHash } })).id;
    adminToken = (await request(app).post('/api/v1/auth/login').send({ email: `admin-${suffix}@example.com`, password })).body.data.token;
    studentToken = (await request(app).post('/api/v1/auth/login').send({ email: `student-${suffix}@example.com`, password })).body.data.token;
  });

  afterAll(async () => {
    await prisma.currentAffair.deleteMany({ where: { id: { in: newsIds } } });
    await prisma.pYQQuestion.deleteMany({ where: { id: { in: questionIds } } });
    await prisma.source.deleteMany({ where: { id: { in: sourceIds } } });
    await prisma.pYQPaper.deleteMany({ where: { paperName: { in: [paperName, `${paperName} Mains`] } } });
    await prisma.user.deleteMany({ where: { id: { in: [adminId, studentId] } } });
    await prisma.$disconnect();
  });

  it('redacts answer keys from news detail and related PYQs', async () => {
    const news = await createNews(true);
    const question = await createQuestion(true);
    expect((await request(app).post(`/api/v1/admin/news/${news.id}/mappings`).set(asAdmin()).send({ pyqQuestionId: question.id, examinationId, relevanceNote: 'Regression mapping' })).status).toBe(201);

    const detail = await request(app).get(`/api/v1/news/${news.id}`);
    expect(detail.status).toBe(200);
    expect(detail.body.data.mappings).toHaveLength(1);
    for (const key of forbiddenPyqKeys) expect(detail.body.data.mappings[0].pyqQuestion).not.toHaveProperty(key);

    const related = await request(app).get(`/api/v1/news/${news.id}/related-pyqs`);
    expect(related.status).toBe(200);
    expect(related.body.data).toHaveLength(1);
    for (const key of forbiddenPyqKeys) expect(related.body.data[0].pyqQuestion).not.toHaveProperty(key);
  });

  it('only replaces the relation types sent in a news update', async () => {
    const news = await createNews(false, { examinationIds: [examinationId] });
    const updated = await request(app).patch(`/api/v1/admin/news/${news.id}`).set(asAdmin()).send({ subjectIds: [] });
    expect(updated.status).toBe(200);
    expect(updated.body.data.examinations).toHaveLength(1);
  });

  it('keeps the correct answer when PYQ options are replaced without a correct label', async () => {
    const question = await createQuestion(false);
    const updated = await request(app).patch(`/api/v1/admin/pyqs/${question.id}`).set(asAdmin()).send({ options: [{ label: 'A', textEn: 'Edited A' }, { label: 'B', textEn: 'Edited B' }] });
    expect(updated.status).toBe(200);
    const correct = updated.body.data.options.find((option: { id: string }) => option.id === updated.body.data.correctOptionId);
    expect(correct?.label).toBe('B');
  });

  it('rejects bookmarks for unpublished content and redacts bookmarked PYQs', async () => {
    const draftNews = await createNews(false);
    const draftQuestion = await createQuestion(false);
    expect((await request(app).post('/api/v1/bookmarks').set(asStudent()).send({ type: 'news', id: draftNews.id })).status).toBe(404);
    expect((await request(app).post('/api/v1/bookmarks').set(asStudent()).send({ type: 'pyq', id: draftQuestion.id })).status).toBe(404);

    const question = await createQuestion(true);
    expect((await request(app).post('/api/v1/bookmarks').set(asStudent()).send({ type: 'pyq', id: question.id })).status).toBe(201);
    const bookmarks = await request(app).get('/api/v1/bookmarks').set(asStudent());
    const saved = bookmarks.body.data.pyqs.find((item: { pyqQuestionId: string }) => item.pyqQuestionId === question.id);
    expect(saved).toBeTruthy();
    for (const key of forbiddenPyqKeys) expect(saved.pyqQuestion).not.toHaveProperty(key);
  });

  it('checks a practice answer without signing in, reveals the key only in the reply, and saves nothing', async () => {
    const question = await createQuestion(true);
    const wrong = question.options.find((option) => option.id !== question.correctOptionId)!;
    const before = await request(app).get('/api/v1/practice/questions?pageSize=50');
    expect(JSON.stringify(before.body)).not.toContain('correctOptionId');
    const miss = await request(app).post('/api/v1/practice/check').send({ pyqQuestionId: question.id, selectedOptionId: wrong.id });
    expect(miss.status).toBe(200);
    expect(miss.body.data).toMatchObject({ isCorrect: false, correctOptionId: question.correctOptionId });
    const hit = await request(app).post('/api/v1/practice/check').send({ pyqQuestionId: question.id, selectedOptionId: question.correctOptionId });
    expect(hit.body.data.isCorrect).toBe(true);
    const other = await createQuestion(true);
    expect((await request(app).post('/api/v1/practice/check').send({ pyqQuestionId: question.id, selectedOptionId: other.options[0]!.id })).status).toBe(400);
    const draft = await createQuestion(false);
    expect((await request(app).post('/api/v1/practice/check').send({ pyqQuestionId: draft.id, selectedOptionId: null })).status).toBe(404);
    const saved = await request(app).post('/api/v1/practice/attempts').set(asStudent()).send({ pyqQuestionId: question.id, selectedOptionId: wrong.id });
    expect(saved.body.data.correctOptionId).toBe(question.correctOptionId);
  });

  it('scores PYQ attempts by the paper marking scheme and practice attempts as 1 or 0, and a skip scores nothing', async () => {
    const before = (await request(app).get('/api/v1/practice/progress?tzOffset=330').set(asStudent())).body.data;
    const question = await createQuestion(true);
    const paper = await prisma.pYQQuestion.findUniqueOrThrow({ where: { id: question.id }, select: { paperId: true } });
    await prisma.pYQPaper.update({ where: { id: paper.paperId }, data: { marksPerQuestion: 2, negativeMarks: 0.5 } });
    const wrong = question.options.find((option) => option.id !== question.correctOptionId)!;
    const attempt = (mode: string, selectedOptionId: string | null) => request(app).post('/api/v1/practice/attempts').set(asStudent()).send({ pyqQuestionId: question.id, selectedOptionId, mode });
    expect((await attempt('PYQ', question.correctOptionId)).body.data).toMatchObject({ outcome: 'correct', points: 2, mode: 'PYQ', repeat: false, scheme: { marksPerQuestion: 2, negativeMarks: 0.5 } });
    expect((await attempt('PYQ', question.correctOptionId)).body.data).toMatchObject({ repeat: true, points: 0 });
    expect((await attempt('PYQ', wrong.id)).body.data).toMatchObject({ outcome: 'wrong', points: 0, repeat: true });
    expect((await attempt('PYQ', null)).body.data).toMatchObject({ outcome: 'skipped', points: 0 });
    expect((await attempt('PRACTICE', question.correctOptionId)).body.data).toMatchObject({ points: 1, scheme: null, repeat: false });
    expect((await attempt('PRACTICE', wrong.id)).body.data).toMatchObject({ outcome: 'wrong', points: 0 });
    const preview = await request(app).post('/api/v1/practice/check').send({ pyqQuestionId: question.id, selectedOptionId: wrong.id, mode: 'PYQ' });
    expect(preview.body.data.points).toBe(-0.5);
    const progress = await request(app).get('/api/v1/practice/progress?tzOffset=330').set(asStudent());
    expect(progress.status).toBe(200);
    // The question was answered right first, so it counts once: +2 marks. The wrong answer and the skip are repeats of it.
    const grew = (key: 'pyq' | 'practice', field: string) => progress.body.data[key][field] - before[key][field];
    expect([grew('pyq', 'attempted'), grew('pyq', 'correct'), grew('pyq', 'wrong'), grew('pyq', 'skipped'), grew('pyq', 'points')]).toEqual([1, 1, 0, 0, 2]);
    expect([grew('practice', 'attempted'), grew('practice', 'correct'), grew('practice', 'points')]).toEqual([1, 1, 1]);
    expect(progress.body.data.repeats - before.repeats).toBe(4);
    const other = await createQuestion(true);
    await request(app).post('/api/v1/practice/attempts').set(asStudent()).send({ pyqQuestionId: other.id, selectedOptionId: null, mode: 'PYQ' });
    expect((await request(app).get('/api/v1/practice/progress?tzOffset=330').set(asStudent())).body.data.pyq.skipped - before.pyq.skipped).toBe(1);
    expect(progress.body.data.streak.studiedToday).toBe(true);
    expect(progress.body.data.days.at(-1)).toMatchObject({ date: progress.body.data.today });
    expect((await request(app).get('/api/v1/practice/progress')).status).toBe(401);
  });

  it('lets an admin audit a student\'s marks, and nobody else', async () => {
    const question = await createQuestion(true);
    const paper = await prisma.pYQQuestion.findUniqueOrThrow({ where: { id: question.id }, select: { paperId: true } });
    await prisma.pYQPaper.update({ where: { id: paper.paperId }, data: { marksPerQuestion: 2, negativeMarks: 0.5 } });
    const wrong = question.options.find((option) => option.id !== question.correctOptionId)!;
    const answer = (selectedOptionId: string | null) => request(app).post('/api/v1/practice/attempts').set(asStudent()).send({ pyqQuestionId: question.id, selectedOptionId, mode: 'PYQ' });
    await answer(wrong.id); await answer(question.correctOptionId);
    const student = (await request(app).get('/api/v1/auth/me').set(asStudent())).body.data;
    expect((await request(app).get(`/api/v1/admin/students/${student.id}/audit`).set(asStudent())).status).toBe(403);
    expect((await request(app).get(`/api/v1/admin/students/${student.id}/audit`)).status).toBe(401);
    const audit = (await request(app).get(`/api/v1/admin/students/${student.id}/audit`).set(asAdmin())).body.data;
    expect(audit.consistent).toBe(true);
    expect(JSON.stringify(audit)).not.toContain('passwordHash');
    const mine = audit.attempts.filter((row: { question: { id: string } }) => row.question.id === question.id);
    expect(mine.map((row: { counted: boolean; marks: number; outcome: string }) => [row.outcome, row.counted, row.marks]).sort()).toEqual([['correct', false, 0], ['wrong', true, -0.5]]);
    const working = audit.byPaper.find((row: { paperId: string }) => row.paperId === paper.paperId);
    expect(working.marks).toBeCloseTo(working.correct * 2 - working.wrong * 0.5, 6);
    expect(working.workings).toBe(`${working.correct} right x 2 - ${working.wrong} wrong x 0.5`);
    expect(working.wrong).toBeGreaterThanOrEqual(1);
    expect(audit.oldProfileShowed.pyqMarks).toBeGreaterThanOrEqual(audit.summary.pyq.points);
    const found = (await request(app).get('/api/v1/admin/students?q=' + encodeURIComponent(student.email.slice(0, 6))).set(asAdmin())).body.data;
    expect(found.some((row: { id: string; answers: number }) => row.id === student.id && row.answers > 0)).toBe(true);
    expect((await request(app).get('/api/v1/admin/students').set(asStudent())).status).toBe(403);
    expect((await request(app).get('/api/v1/admin/students/not-a-uuid/audit').set(asAdmin())).status).toBe(400);
  });

  it('keeps extra AI questions for a published article hidden until an admin publishes them', async () => {
    const headline = `Drafts news ${suffix}`;
    const article = await createNews(true, { headlineEn: headline });
    const q = (text: string) => ({ format: 'SINGLE_CORRECT', questionEn: text, options: [{ label: 'A', textEn: 'one' }, { label: 'B', textEn: 'two' }], correctLabel: 'B', explanationEn: 'Because two.' });
    const upload = (body: object, headers = asAdmin()) => request(app).post('/api/v1/admin/news/question-drafts').set(headers).send(body);
    const doc = { kind: 'ARTICLE_QUESTIONS', items: [{ headlineEn: headline.toUpperCase(), practiceQuestions: [q(`First ${suffix}?`), q(`Second ${suffix}?`), q(`first ${suffix}?`)] }, { headlineEn: 'No such article', practiceQuestions: [q('x?')] }] };
    expect((await upload(doc, asStudent())).status).toBe(403);
    expect((await upload({ kind: 'ARTICLE', items: [] })).status).toBe(400);
    expect((await upload({ kind: 'ARTICLE_QUESTIONS', items: [{ headlineEn: headline, practiceQuestions: [{ ...q('bad?'), correctLabel: 'Z' }] }] })).status).toBe(400);
    const result = await upload(doc);
    expect(result.status).toBe(201);
    expect(result.body.data).toMatchObject({ added: 2, duplicates: 1, unmatchedCount: 1, unmatched: ['No such article'] });
    expect((await upload(doc)).body.data).toMatchObject({ added: 0, duplicates: 3 });
    // Drafts are invisible to students everywhere.
    const page = (await request(app).get(`/api/v1/news/${article.id}`)).body.data;
    expect(page.practiceQuestions).toHaveLength(0);
    const months = (await request(app).get('/api/v1/news/months')).body.data as { questions: number }[];
    expect(JSON.stringify(months)).not.toContain('correctLabel');
    const drafts = (await request(app).get('/api/v1/admin/news/question-drafts').set(asAdmin())).body;
    const mine = drafts.data.filter((row: { currentAffair: { id: string } }) => row.currentAffair.id === article.id);
    expect(mine).toHaveLength(2);
    expect((await request(app).get(`/api/v1/news/practice/${mine[0].id}/check`).send({ label: 'B' })).status).toBe(404);
    expect((await request(app).post(`/api/v1/news/practice/${mine[0].id}/check`).send({ label: 'B' })).status).toBe(404);
    expect((await request(app).get('/api/v1/admin/news/question-drafts').set(asStudent())).status).toBe(403);
    // Publish one, discard the other.
    expect((await request(app).post('/api/v1/admin/news/question-drafts/publish').set(asAdmin()).send({ ids: [mine[0].id] })).body.data.published).toBe(1);
    expect((await request(app).get(`/api/v1/news/${article.id}`)).body.data.practiceQuestions).toHaveLength(1);
    expect((await request(app).post(`/api/v1/news/practice/${mine[0].id}/check`).send({ label: 'B' })).body.data).toMatchObject({ correct: true });
    expect((await request(app).post('/api/v1/admin/news/question-drafts/discard').set(asAdmin()).send({ ids: [mine[1].id] })).body.data.discarded).toBe(1);
    expect((await request(app).post('/api/v1/admin/news/question-drafts/publish').set(asAdmin()).send({ ids: [] })).status).toBe(400);
  });

  it('rejects questions that mix Hindi into English text and lets an admin find and remove ones already stored', async () => {
    const headline = `Language news ${suffix}`;
    const article = await createNews(true, { headlineEn: headline });
    const mixed = { format: 'SINGLE_CORRECT', questionEn: `Consider पुढील statements ${suffix}?`, options: [{ label: 'A', textEn: 'one' }, { label: 'B', textEn: 'two' }], correctLabel: 'B', explanationEn: 'Because two.' };
    const clean = { ...mixed, questionEn: `Plain English ${suffix}?` };
    const upload = (question: object) => request(app).post('/api/v1/admin/news/question-drafts').set(asAdmin()).send({ kind: 'ARTICLE_QUESTIONS', items: [{ headlineEn: headline, practiceQuestions: [question] }] });
    expect((await upload(mixed)).status).toBe(400);
    expect((await upload({ ...clean, options: [{ label: 'A', textEn: 'एक' }, { label: 'B', textEn: 'two' }] })).status).toBe(400);
    expect((await upload(clean)).status).toBe(201);
    // Something stored before the guard existed:
    const stored = await prisma.newsPracticeQuestion.create({ data: { currentAffairId: article.id, position: 9, format: 'SINGLE_CORRECT', questionEn: `Consider पुढील ${suffix}`, options: mixed.options, correctLabel: 'B', explanationEn: 'x', published: true } });
    expect((await request(app).get('/api/v1/admin/news/question-audit').set(asStudent())).status).toBe(403);
    const audit = (await request(app).get('/api/v1/admin/news/question-audit').set(asAdmin())).body;
    const ids = audit.data.map((row: { id: string }) => row.id);
    expect(ids).toContain(stored.id);
    // A match question that lost its lists is refused on upload, and found (and bulk-removed) when stored:
    const noLists = { format: 'MATCH_FOLLOWING', questionEn: `Match the species with their status ${suffix}:`, options: [{ label: 'A', textEn: 'a-1, b-2' }, { label: 'B', textEn: 'a-2, b-1' }], correctLabel: 'B', explanationEn: 'x' };
    expect((await upload(noLists)).status).toBe(400);
    expect((await upload({ ...noLists, questionEn: `Match List-I with List-II ${suffix}:\nList-I: a. Alpha b. Beta\nList-II: 1. One 2. Two` })).status).toBe(201);
    const broken = await prisma.newsPracticeQuestion.create({ data: { currentAffairId: article.id, position: 10, format: 'MATCH_FOLLOWING', questionEn: noLists.questionEn, options: noLists.options, correctLabel: 'B', explanationEn: 'x', published: true } });
    const flagged = (await request(app).get('/api/v1/admin/news/question-audit').set(asAdmin())).body.data as { id: string; problem: string }[];
    expect(flagged.find((row) => row.id === broken.id)?.problem).toMatch(/without the lists/);
    expect((await request(app).post('/api/v1/admin/news/practice-questions/bulk-delete').set(asAdmin()).send({ ids: [broken.id] })).body.data.deleted).toBe(1);
    expect((await request(app).delete(`/api/v1/admin/news/practice-questions/${stored.id}`).set(asAdmin())).status).toBe(204);
    expect((await request(app).get('/api/v1/admin/news/question-audit').set(asAdmin())).body.data.map((row: { id: string }) => row.id)).not.toContain(stored.id);
  });

  it('builds practice sets from past and current-affairs questions, hides drafts and keys, and scores current-affairs answers once', async () => {
    const article = await createNews(true, { headlineEn: `Practice sets news ${suffix}`, publishedAt: '2031-03-15T00:00:00.000Z' });
    const make = (text: string, published: boolean) => prisma.newsPracticeQuestion.create({ data: { currentAffairId: article.id, format: 'SINGLE_CORRECT', questionEn: text, options: [{ label: 'A', textEn: 'one' }, { label: 'B', textEn: 'two' }], correctLabel: 'B', explanationEn: 'Because two.', published } });
    const live = await make(`Live ${suffix}?`, true); const draft = await make(`Draft ${suffix}?`, false);
    const month = '2031-03';
    const set = async (query: string) => (await request(app).get(`/api/v1/practice/session?${query}`)).body.data as { available: { pyq: number; ca: number }; questions: { kind: string; id: string; options: { id: string }[] }[] };
    const all = await set(`source=CA&count=50&month=${month}`);
    expect(all.questions.some((q) => q.id === live.id)).toBe(true);
    expect(all.questions.some((q) => q.id === draft.id)).toBe(false);
    expect(JSON.stringify(all)).not.toMatch(/correctLabel|correctOptionId|explanationEn/);
    expect((await set('source=CA&count=0&month=1999-01')).available.ca).toBe(0);
    const years = (await request(app).get('/api/v1/practice/years')).body.data as number[];
    expect(years).toEqual([...years].sort((a, b) => b - a));
    expect((await set(`source=PYQ&count=5&month=${month}`)).questions.every((q) => q.kind === 'PYQ')).toBe(true);
    const mixed = await set('source=MIXED&count=6');
    expect(mixed.questions.length).toBeLessThanOrEqual(6);
    expect((await set(`source=CA&count=50&month=${month}&exclude=ca:${live.id}`)).questions.some((q) => q.id === live.id)).toBe(false);
    expect(new Set((await set('source=MIXED&count=20')).questions.map((q) => q.id)).size).toBe((await set('source=MIXED&count=20')).questions.length);
    // Checking is public and saves nothing; attempts need an account.
    const check = (label: string | null) => request(app).post('/api/v1/practice/ca-check').send({ questionId: live.id, label });
    expect((await check('B')).body.data).toMatchObject({ outcome: 'correct', correctOptionId: 'B', points: 1 });
    expect((await check('Z')).status).toBe(400);
    expect((await request(app).post('/api/v1/practice/ca-check').send({ questionId: draft.id, label: 'B' })).status).toBe(404);
    expect((await request(app).post('/api/v1/practice/ca-attempts').send({ questionId: live.id, label: 'B' })).status).toBe(401);
    const before = (await request(app).get('/api/v1/practice/progress?tzOffset=330').set(asStudent())).body.data;
    const attempt = (label: string | null) => request(app).post('/api/v1/practice/ca-attempts').set(asStudent()).send({ questionId: live.id, label });
    expect((await attempt('A')).body.data).toMatchObject({ outcome: 'wrong', points: 0, repeat: false });
    expect((await attempt('B')).body.data).toMatchObject({ outcome: 'correct', points: 0, repeat: true });
    const after = (await request(app).get('/api/v1/practice/progress?tzOffset=330').set(asStudent())).body.data;
    // Counted once, by its first answer (wrong): no points, one more wrong answer, and the second try is a repeat.
    expect(after.practice.attempted - before.practice.attempted).toBe(1);
    expect(after.practice.wrong - before.practice.wrong).toBe(1);
    expect(after.practice.points - before.practice.points).toBe(0);
    expect(after.repeats - before.repeats).toBe(1);
    expect(after.recent.some((row: { question: { kind: string; articleId: string } }) => row.question.kind === 'CA' && row.question.articleId === article.id)).toBe(true);
  });

  it('serves the next unsolved question for the solve flow and honours the session exclude list', async () => {
    const first = await createQuestion(true);
    const second = await createQuestion(true);
    const paperIds = (await prisma.pYQQuestion.findMany({ where: { id: { in: [first.id, second.id] } }, select: { paperId: true } })).map((row) => row.paperId);
    const next = async (query: string, auth = true) => { const r = request(app).get(`/api/v1/practice/next?year=2096${query}`); return (await (auth ? r.set(asStudent()) : r)).body.data as { question: { id: string } | null; remaining: number };
    };
    const open = await next('', false);
    expect(open.question).not.toBeNull();
    expect(JSON.stringify(open)).not.toContain('"correctOptionId"');
    const all = new Set<string>(); let cursor = open;
    for (let i = 0; i < 40 && cursor.question; i++) { all.add(cursor.question.id); cursor = await next(`&exclude=${[...all].join(',')}`, false); }
    expect(all.has(first.id) && all.has(second.id)).toBe(true);
    expect(cursor.question).toBeNull();
    await request(app).post('/api/v1/practice/attempts').set(asStudent()).send({ pyqQuestionId: first.id, selectedOptionId: first.options[0]!.id, mode: 'PYQ' });
    const afterAttempt = await next('');
    expect(afterAttempt.question?.id).not.toBe(first.id);
    expect(paperIds.length).toBe(2);
  });

  it('rejects practice attempts with an option from another question', async () => {
    const question = await createQuestion(true);
    const other = await createQuestion(true);
    const foreignOption = other.options[0].id;
    const response = await request(app).post('/api/v1/practice/attempts').set(asStudent()).send({ pyqQuestionId: question.id, selectedOptionId: foreignOption });
    expect(response.status).toBe(400);
    const attempts = await request(app).get('/api/v1/practice/attempts').set(asStudent());
    for (const attempt of attempts.body.data) expect(attempt.pyqQuestion).not.toHaveProperty('correctOptionId');
  });

  it('never returns sourceText for summary-with-link sources', async () => {
    const source = await request(app).post('/api/v1/admin/sources').set(asAdmin()).send({ name: `Synthetic source ${suffix}`, kind: 'NEWSPAPER_EDITORIAL' });
    expect(source.status).toBe(201);
    sourceIds.push(source.body.data.id);
    const news = await createNews(true, { sourceId: source.body.data.id, sourceText: 'Synthetic private text' });
    expect((await request(app).post('/api/v1/bookmarks').set(asStudent()).send({ type: 'news', id: news.id })).status).toBe(201);
    const list = await request(app).get('/api/v1/news?pageSize=50');
    const detail = await request(app).get(`/api/v1/news/${news.id}`);
    const bookmarks = await request(app).get('/api/v1/bookmarks').set(asStudent());
    for (const response of [list, detail, bookmarks]) {
      expect(response.status).toBe(200);
      expect(JSON.stringify(response.body)).not.toContain('Synthetic private text');
    }
    expect(detail.body.data).not.toHaveProperty('fullText');
    for (const key of ['sourceText', 'reviewedById', 'aiDrafted', 'retrievedAt', 'status', 'publicationStatus']) expect(detail.body.data).not.toHaveProperty(key);
  });

  it('returns fullText only for licensed sources', async () => {
    const source = await request(app).post('/api/v1/admin/sources').set(asAdmin()).send({ name: `Synthetic licensed ${suffix}`, kind: 'NEWSPAPER_EDITORIAL', displayPolicy: 'FULL_TEXT_LICENSED' });
    expect(source.status).toBe(201);
    sourceIds.push(source.body.data.id);
    const news = await createNews(true, { sourceId: source.body.data.id, sourceText: 'Synthetic private text' });
    expect((await request(app).post('/api/v1/bookmarks').set(asStudent()).send({ type: 'news', id: news.id })).status).toBe(201);
    const detail = await request(app).get(`/api/v1/news/${news.id}`);
    expect(detail.status).toBe(200);
    expect(detail.body.data.fullText).toBe('Synthetic private text');
    const list = await request(app).get('/api/v1/news?pageSize=50');
    const bookmarks = await request(app).get('/api/v1/bookmarks').set(asStudent());
    for (const response of [list, bookmarks]) {
      expect(JSON.stringify(response.body)).not.toContain('Synthetic private text');
      expect(JSON.stringify(response.body)).not.toContain('sourceText');
      expect(JSON.stringify(response.body)).not.toContain('fullText');
    }
  });

  it('excludes descriptive questions from practice and shows marks', async () => {
    const question = await createQuestion(true, { format: 'DESCRIPTIVE', options: [], correctLabel: undefined, marks: 8, wordLimit: 125 });
    const detail = await request(app).get(`/api/v1/pyqs/${question.id}`);
    expect(detail.status).toBe(200);
    expect(detail.body.data.marks).toBe(8);
    expect(detail.body.data.wordLimit).toBe(125);
    const practice = await request(app).get('/api/v1/practice/questions?pageSize=50');
    expect(practice.body.data.some((item: { id: string }) => item.id === question.id)).toBe(false);
    const attempt = await request(app).post('/api/v1/practice/attempts').set(asStudent()).send({ pyqQuestionId: question.id, selectedOptionId: null });
    expect(attempt.status).toBe(404);
  });

  it('practice excludes any question from a Mains paper even if a legacy row is not descriptive', async () => {
    const paper = await prisma.pYQPaper.create({ data: { examinationId, year: 2095, paperName: `${paperName} Mains`, stage: 'MAINS' } });
    const legacy = await prisma.pYQQuestion.create({ data: { paperId: paper.id, questionEn: `Regression legacy mains ${suffix}`, format: 'SINGLE_CORRECT', verificationStatus: 'VERIFIED', publicationStatus: 'PUBLISHED', options: { create: [{ label: 'A', textEn: 'Option A' }, { label: 'B', textEn: 'Option B' }] } }, include: { options: true } });
    questionIds.push(legacy.id);
    await prisma.pYQQuestion.update({ where: { id: legacy.id }, data: { correctOptionId: legacy.options[0].id } });
    const practice = await request(app).get('/api/v1/practice/questions?pageSize=50');
    expect(practice.body.data.some((item: { id: string }) => item.id === legacy.id)).toBe(false);
    const attempt = await request(app).post('/api/v1/practice/attempts').set(asStudent()).send({ pyqQuestionId: legacy.id, selectedOptionId: legacy.options[0].id });
    expect(attempt.status).toBe(404);
  });

  it('PATCH cannot drop the answer key of an already published multiple-choice question', async () => {
    const mcq = await createQuestion(true);
    const refused = await request(app).patch(`/api/v1/admin/pyqs/${mcq.id}`).set(asAdmin()).send({ options: [{ label: 'A', textEn: 'New A' }, { label: 'B', textEn: 'New B' }], correctLabel: 'Z' });
    expect(refused.status).toBe(400);
    const dropped = await request(app).patch(`/api/v1/admin/pyqs/${mcq.id}`).set(asAdmin()).send({ options: [{ label: 'C', textEn: 'New C' }, { label: 'D', textEn: 'New D' }] });
    expect(dropped.status).toBe(409);
    expect(dropped.body.error.message).toBe('Add the answer key before publishing');
    const stored = await prisma.pYQQuestion.findUniqueOrThrow({ where: { id: mcq.id }, include: { options: true } });
    expect(stored.correctOptionId).toBe(mcq.correctOptionId);
    expect(stored.options.map((option) => option.label).sort()).toEqual(['A', 'B']);
    const draft = await createQuestion(false);
    const ok = await request(app).patch(`/api/v1/admin/pyqs/${draft.id}`).set(asAdmin()).send({ options: [{ label: 'C', textEn: 'New C' }, { label: 'D', textEn: 'New D' }] });
    expect(ok.status).toBe(200);
  });

  it('refuses to publish a multiple-choice question without an answer key', async () => {
    const mcq = await createQuestion(false, { correctLabel: undefined });
    const refused = await request(app).post(`/api/v1/admin/pyqs/${mcq.id}/publish`).set(asAdmin());
    expect(refused.status).toBe(409);
    expect(refused.body.error.message).toBe('Add the answer key before publishing');
    const patched = await request(app).patch(`/api/v1/admin/pyqs/${mcq.id}`).set(asAdmin()).send({ publicationStatus: 'PUBLISHED' });
    expect(patched.status).toBe(409);
    expect(patched.body.error.message).toBe('Add the answer key before publishing');
    const stillDraft = await prisma.pYQQuestion.findUniqueOrThrow({ where: { id: mcq.id } });
    expect(stillDraft.publicationStatus).toBe('DRAFT');
    const created = await request(app).post('/api/v1/admin/pyqs').set(asAdmin()).send({ examinationId, year: 2096, paperName, questionEn: `Regression question ${suffix}`, options: [{ label: 'A', textEn: 'Option A' }], publicationStatus: 'PUBLISHED' });
    expect(created.status).toBe(409);
    expect(created.body.error.message).toBe('Add the answer key before publishing');
    const withKey = await request(app).patch(`/api/v1/admin/pyqs/${mcq.id}`).set(asAdmin()).send({ options: [{ label: 'A', textEn: 'Option A' }, { label: 'B', textEn: 'Option B' }], correctLabel: 'B', publicationStatus: 'PUBLISHED' });
    expect(withKey.status).toBe(200);
    const descriptive = await createQuestion(false, { format: 'DESCRIPTIVE', options: [], correctLabel: undefined });
    expect((await request(app).post(`/api/v1/admin/pyqs/${descriptive.id}/publish`).set(asAdmin())).status).toBe(200);
  });

  it('uses the current database role instead of the role inside the token', async () => {
    const email = `demoted-${suffix}@example.com`;
    const demoted = await prisma.user.create({ data: { email, name: 'Demoted Admin', passwordHash: await bcrypt.hash(password, 4), role: 'ADMIN' } });
    try {
      const token = (await request(app).post('/api/v1/auth/login').send({ email, password })).body.data.token;
      expect((await request(app).get('/api/v1/admin/dashboard').set('Authorization', `Bearer ${token}`)).status).toBe(200);
      await prisma.user.update({ where: { id: demoted.id }, data: { role: 'STUDENT' } });
      expect((await request(app).get('/api/v1/admin/dashboard').set('Authorization', `Bearer ${token}`)).status).toBe(403);
      await prisma.user.delete({ where: { id: demoted.id } });
      expect((await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${token}`)).status).toBe(401);
    } finally {
      await prisma.user.deleteMany({ where: { id: demoted.id } });
    }
  });

  it('returns 404 for unknown API routes instead of an auth error', async () => {
    const response = await request(app).get('/api/v1/does-not-exist');
    expect(response.status).toBe(404);
  });
});
