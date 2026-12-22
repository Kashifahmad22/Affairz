import bcrypt from 'bcryptjs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { prisma } from './lib/prisma';
import { app } from './server';

/**
 * B6.3: the subject a student is SHOWN for a current-affairs question or article must be the subject the answer counts toward
 * (the rule in lib/subjectAttribution: alphabetically first name, case-insensitive, ties by id). These cases cover the single-subject and
 * untagged articles, and the shape of the news responses, which must not change.
 */
const suffix = `shown-${Date.now()}`;
const password = 'shown-subject-pass-123';
const api = (path: string) => `/api/v1${path}`;
const MONTH = '2032-03';
let userId = ''; let token = ''; let alphaId = '';
const subjectIds: string[] = []; const articleIds: string[] = [];
const questionOf: Record<string, string> = {}; const articleOf: Record<string, string> = {};
const sub = async (nameEn: string) => { const id = (await prisma.subject.create({ data: { nameEn } })).id; subjectIds.push(id); return id; };
/** Publishes an article with one practice question that the student then answers wrongly. Subjects are tagged in the order given. */
const article = async (label: string, subjects: string[], minutes: number) => {
  const a = await prisma.currentAffair.create({ data: { headlineEn: `Shown ${label} ${suffix}`, summaryEn: 'S', contentEn: 'C', sourceName: 'src', publishedAt: new Date(Date.UTC(2032, 2, 15, 0, minutes)), status: 'VERIFIED', publicationStatus: 'PUBLISHED' } });
  articleIds.push(a.id); articleOf[label] = a.id;
  for (const subjectId of subjects) await prisma.currentAffairSubject.create({ data: { currentAffairId: a.id, subjectId } });
  const q = await prisma.newsPracticeQuestion.create({ data: { currentAffairId: a.id, format: 'SINGLE_CORRECT', questionEn: `Shown Q ${label} ${suffix}`, options: [{ label: 'A', textEn: 'one' }, { label: 'B', textEn: 'two' }], correctLabel: 'B', explanationEn: 'e', published: true } });
  questionOf[label] = q.id;
  await prisma.newsQuestionAttempt.create({ data: { userId, newsQuestionId: q.id, selectedLabel: 'A', isCorrect: false, createdAt: new Date(Date.UTC(2032, 2, 16, 5, minutes)) } });
};
const auth = () => ({ Authorization: `Bearer ${token}` });
type Shown = { id: string; subject: string | null };
const sessionSubjects = async () => {
  const r = await request(app).get(api(`/practice/session?source=CA&count=50&month=${MONTH}`)); expect(r.status).toBe(200);
  return Object.fromEntries((r.body.data.questions as Shown[]).map((q) => [q.id, q.subject]));
};
const mistakeSubjects = async () => {
  const r = await request(app).get(api('/practice/mistakes?kind=CA&limit=50')).set(auth()); expect(r.status).toBe(200);
  return Object.fromEntries((r.body.data.items as { question: Shown }[]).map((item) => [item.question.id, item.question.subject]));
};
const names = (subjects: { subject: { nameEn: string } }[]) => subjects.map((row) => row.subject.nameEn);

describe('subject shown for current-affairs questions and articles', () => {
  beforeAll(async () => {
    const user = await prisma.user.create({ data: { email: `u-${suffix}@example.com`, name: 'Shown', passwordHash: await bcrypt.hash(password, 4), role: 'STUDENT' } });
    userId = user.id; token = (await request(app).post(api('/auth/login')).send({ email: user.email, password })).body.data.token as string;
    // Tags are stored in the REVERSE of alphabetical order on the multi-subject article, so the first stored tag is never the rule's choice.
    const zulu = await sub(`Zulu ${suffix}`); const alpha = await sub(`Alpha ${suffix}`); const mike = await sub(`mike ${suffix}`); alphaId = alpha;
    await article('single', [alpha], 1);
    await article('multi', [zulu, mike, alpha], 2);
    await article('untagged', [], 3);
  });
  afterAll(async () => {
    await prisma.newsQuestionAttempt.deleteMany({ where: { userId } });
    await prisma.currentAffair.deleteMany({ where: { id: { in: articleIds } } });
    await prisma.subject.deleteMany({ where: { id: { in: subjectIds } } });
    await prisma.user.deleteMany({ where: { id: userId } });
    await prisma.$disconnect();
  });

  it('shows the article’s only subject, or none, in a practice set and in mistakes', async () => {
    for (const read of [sessionSubjects, mistakeSubjects]) {
      const shown = await read();
      expect(shown[questionOf.single]).toBe(`Alpha ${suffix}`); expect(shown[questionOf.untagged]).toBeNull();
      expect(shown[questionOf.multi]).toEqual(expect.stringContaining(suffix));
    }
  });
  it('keeps the news responses the same shape: every tagged subject is present with its id and name', async () => {
    const study = await request(app).get(api(`/news/study?month=${MONTH}`)); expect(study.status).toBe(200);
    const row = (study.body.data as { id: string; subjects: { subject: { id: string; nameEn: string } }[] }[]).find((item) => item.id === articleOf.multi)!;
    expect(names(row.subjects).sort()).toEqual([`Alpha ${suffix}`, `Zulu ${suffix}`, `mike ${suffix}`].sort());
    for (const tag of row.subjects) expect(Object.keys(tag.subject).sort()).toEqual(['id', 'nameEn']);
    const list = await request(app).get(api(`/news?month=${MONTH}&pageSize=50`)); expect(list.status).toBe(200);
    const listed = (list.body.data as { id: string; subjects: { subject: { nameEn: string } }[] }[]).find((item) => item.id === articleOf.multi)!;
    expect(names(listed.subjects).sort()).toEqual(names(row.subjects).sort());
    const detail = await request(app).get(api(`/news/${articleOf.multi}`)); expect(detail.status).toBe(200);
    expect(names(detail.body.data.subjects).sort()).toEqual(names(row.subjects).sort());
    const untagged = await request(app).get(api(`/news/${articleOf.untagged}`)); expect(untagged.body.data.subjects).toEqual([]);
  });
  it('keeps the subject filter meaning "tagged with this subject" on practice sets', async () => {
    const r = await request(app).get(api(`/practice/session?source=CA&count=50&month=${MONTH}&subjectId=${alphaId}`));
    expect((r.body.data.questions as Shown[]).map((q) => q.id).sort()).toEqual([questionOf.single, questionOf.multi].sort());
  });

  it('shows a multi-subject article’s counted subject in a practice set and in mistakes, whatever order the tags were stored', async () => {
    for (let i = 0; i < 3; i += 1) for (const read of [sessionSubjects, mistakeSubjects]) expect((await read())[questionOf.multi]).toBe(`Alpha ${suffix}`);
  });
  it('shows the subject the answer is counted under in the Progress tab', async () => {
    const shown = await mistakeSubjects();
    const progress = await request(app).get(api('/practice/progress?tzOffset=0')).set(auth());
    const counted = Object.fromEntries((progress.body.data.bySubject as { subject: string; attempted: number }[]).map((row) => [row.subject, row.attempted]));
    expect(shown[questionOf.single]).toBe(`Alpha ${suffix}`); expect(shown[questionOf.multi]).toBe(`Alpha ${suffix}`);
    expect(counted[`Alpha ${suffix}`]).toBe(2); expect(counted[`Zulu ${suffix}`]).toBeUndefined(); expect(counted[`mike ${suffix}`]).toBeUndefined();
  });
  it('lists an article’s subjects in the rule’s order in the news list, study, detail and saved articles', async () => {
    const expected = [`Alpha ${suffix}`, `mike ${suffix}`, `Zulu ${suffix}`];
    const study = await request(app).get(api(`/news/study?month=${MONTH}`));
    expect(names((study.body.data as { id: string; subjects: { subject: { nameEn: string } }[] }[]).find((item) => item.id === articleOf.multi)!.subjects)).toEqual(expected);
    const list = await request(app).get(api(`/news?month=${MONTH}&pageSize=50`));
    expect(names((list.body.data as { id: string; subjects: { subject: { nameEn: string } }[] }[]).find((item) => item.id === articleOf.multi)!.subjects)).toEqual(expected);
    expect(names((await request(app).get(api(`/news/${articleOf.multi}`))).body.data.subjects)).toEqual(expected);
    await request(app).post(api('/bookmarks')).set(auth()).send({ type: 'news', id: articleOf.multi });
    const saved = await request(app).get(api('/bookmarks')).set(auth());
    const row = (saved.body.data.news as { currentAffairId: string; currentAffair: { subjects: { subject: { nameEn: string } }[] } }[]).find((item) => item.currentAffairId === articleOf.multi)!;
    expect(names(row.currentAffair.subjects)).toEqual(expected);
    await prisma.currentAffairBookmark.deleteMany({ where: { userId } });
  });
});
