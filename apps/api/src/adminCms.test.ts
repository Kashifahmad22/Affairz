import bcrypt from 'bcryptjs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { prisma } from './lib/prisma';
import { app } from './server';
import { defaultScheme, pointsFor, schemeOf } from './modules/practice/scoring';

const suffix = `cms-${Date.now()}`;
const password = 'cms-password-123';
const paperPrefix = `CMS Paper ${suffix}`;
let examinationId = ''; let adminToken = ''; let studentToken = ''; let adminId = ''; let studentId = '';
const newsIds: string[] = []; const subjectIds: string[] = [];
const asAdmin = () => ({ Authorization: `Bearer ${adminToken}` });
const asStudent = () => ({ Authorization: `Bearer ${studentToken}` });
const api = (path: string) => `/api/v1${path}`;

async function news(extra: Record<string, unknown> = {}, publish = true) {
  const response = await request(app).post(api('/admin/news')).set(asAdmin()).send({ headlineEn: `CMS article ${suffix} ${newsIds.length}`, summaryEn: 'Summary', contentEn: 'Content', sourceName: 'CMS source', publishedAt: new Date().toISOString(), ...extra });
  expect(response.status).toBe(201); newsIds.push(response.body.data.id);
  if (publish) expect((await request(app).post(api(`/admin/news/${response.body.data.id}/publish`)).set(asAdmin())).status).toBe(200);
  return response.body.data as { id: string; headlineEn: string };
}
const pyq = (paperName: string, extra: Record<string, unknown> = {}) => request(app).post(api('/admin/pyqs')).set(asAdmin()).send({ examinationId, year: 2095, paperName, questionEn: `CMS question ${suffix}`, options: [{ label: 'A', textEn: 'Right' }, { label: 'B', textEn: 'Wrong' }], correctLabel: 'A', ...extra });

describe('admin CMS', () => {
  beforeAll(async () => {
    examinationId = (await prisma.examination.findUniqueOrThrow({ where: { code: 'UPPCS' } })).id;
    const passwordHash = await bcrypt.hash(password, 4);
    adminId = (await prisma.user.create({ data: { email: `admin-${suffix}@example.com`, name: 'CMS Admin', passwordHash, role: 'ADMIN' } })).id;
    studentId = (await prisma.user.create({ data: { email: `student-${suffix}@example.com`, name: 'CMS Student', passwordHash } })).id;
    adminToken = (await request(app).post(api('/auth/login')).send({ email: `admin-${suffix}@example.com`, password })).body.data.token;
    studentToken = (await request(app).post(api('/auth/login')).send({ email: `student-${suffix}@example.com`, password })).body.data.token;
  });
  afterAll(async () => {
    await prisma.currentAffair.deleteMany({ where: { id: { in: newsIds } } });
    await prisma.pYQQuestion.deleteMany({ where: { paper: { paperName: { startsWith: paperPrefix } } } });
    await prisma.pYQPaper.deleteMany({ where: { paperName: { startsWith: paperPrefix } } });
    await prisma.subject.deleteMany({ where: { id: { in: subjectIds } } });
    await prisma.user.deleteMany({ where: { id: { in: [adminId, studentId] } } });
    await prisma.$disconnect();
  });

  describe('archiving an article (F1)', () => {
    it('hides an archived article from every student surface, keeps it in the admin list, and can be republished', async () => {
      const article = await news({ headlineEn: `Archivable ${suffix}` });
      expect((await request(app).post(api('/bookmarks')).set(asStudent()).send({ type: 'news', id: article.id })).status).toBe(201);
      const visible = async () => ({
        list: (await request(app).get(api(`/news?search=${encodeURIComponent(article.headlineEn)}`))).body.data.some((item: { id: string }) => item.id === article.id),
        detail: (await request(app).get(api(`/news/${article.id}`))).status,
        bookmarks: (await request(app).get(api('/bookmarks')).set(asStudent())).body.data.news.some((item: { currentAffairId: string }) => item.currentAffairId === article.id),
        similar: (await request(app).get(api(`/news/${article.id}/similar-pyqs`))).status,
        related: (await request(app).get(api(`/news/${article.id}/related-pyqs`))).body.data,
      });
      expect(await visible()).toMatchObject({ list: true, detail: 200, bookmarks: true, similar: 200 });

      expect((await request(app).delete(api(`/admin/news/${article.id}`)).set(asAdmin())).status).toBe(204);
      expect(await visible()).toEqual({ list: false, detail: 404, bookmarks: false, similar: 404, related: [] });
      const admin = await request(app).get(api('/admin/news?publicationStatus=ARCHIVED&search=' + encodeURIComponent(article.headlineEn))).set(asAdmin());
      expect(admin.body.data.find((item: { id: string }) => item.id === article.id)).toMatchObject({ publicationStatus: 'ARCHIVED' });

      expect((await request(app).post(api(`/admin/news/${article.id}/publish`)).set(asAdmin())).status).toBe(200);
      expect((await visible()).detail).toBe(200);
    });
    it('does not offer a POST /archive route (the UI uses DELETE)', async () => {
      const article = await news({}, false);
      expect((await request(app).post(api(`/admin/news/${article.id}/archive`)).set(asAdmin())).status).toBe(404);
    });
  });

  describe('subjects, topics and examinations on an article (F2)', () => {
    it('persists and returns classifications, rejects mismatched topics, and shows them to students', async () => {
      const subjectA = await prisma.subject.create({ data: { nameEn: `CMS Subject A ${suffix}` } });
      const subjectB = await prisma.subject.create({ data: { nameEn: `CMS Subject B ${suffix}` } });
      subjectIds.push(subjectA.id, subjectB.id);
      const topicA = await prisma.topic.create({ data: { subjectId: subjectA.id, nameEn: 'Topic A' } });
      const topicB = await prisma.topic.create({ data: { subjectId: subjectB.id, nameEn: 'Topic B' } });

      const created = await news({ subjectIds: [subjectA.id], topicIds: [topicA.id], examinationIds: [examinationId] });
      const adminList = await request(app).get(api('/admin/news?search=' + encodeURIComponent(created.headlineEn))).set(asAdmin());
      const row = adminList.body.data.find((item: { id: string }) => item.id === created.id);
      expect(row.subjects.map((x: { subjectId: string }) => x.subjectId)).toEqual([subjectA.id]);
      expect(row.topics.map((x: { topicId: string }) => x.topicId)).toEqual([topicA.id]);
      expect(row.examinations.map((x: { examinationId: string }) => x.examinationId)).toEqual([examinationId]);
      const student = await request(app).get(api(`/news/${created.id}`));
      expect(student.body.data.subjects[0].subject.nameEn).toBe(`CMS Subject A ${suffix}`);
      expect(student.body.data.topics[0].topic.nameEn).toBe('Topic A');

      const wrongTopic = await request(app).post(api('/admin/news')).set(asAdmin()).send({ headlineEn: `Bad ${suffix}`, summaryEn: 's', contentEn: 'c', sourceName: 'x', publishedAt: new Date().toISOString(), subjectIds: [subjectA.id], topicIds: [topicB.id] });
      expect(wrongTopic.status).toBe(400); expect(wrongTopic.body.error.message).toContain('does not belong');
      const noSubject = await request(app).patch(api(`/admin/news/${created.id}`)).set(asAdmin()).send({ topicIds: [topicB.id] });
      expect(noSubject.status).toBe(400);
      const dropSubject = await request(app).patch(api(`/admin/news/${created.id}`)).set(asAdmin()).send({ subjectIds: [subjectB.id] });
      expect(dropSubject.status).toBe(400); // the stored topic A would no longer match
      const unknown = await request(app).patch(api(`/admin/news/${created.id}`)).set(asAdmin()).send({ subjectIds: ['00000000-0000-4000-8000-000000000000'] });
      expect(unknown.status).toBe(400);

      const moved = await request(app).patch(api(`/admin/news/${created.id}`)).set(asAdmin()).send({ subjectIds: [subjectB.id], topicIds: [topicB.id] });
      expect(moved.status).toBe(200); expect(moved.body.data.topics[0].topicId).toBe(topicB.id); expect(moved.body.data.examinations).toHaveLength(1);
    });
  });

  describe('marking scheme on admin-created papers (F14)', () => {
    it('stores a valid scheme, which practice scoring then uses', async () => {
      const paperName = `${paperPrefix} scheme`;
      const created = await pyq(paperName, { marksPerQuestion: 2, negativeMarks: 0.5, markingNote: 'Set by test' });
      expect(created.status).toBe(201); expect(created.body.data.paper).toMatchObject({ marksPerQuestion: 2, negativeMarks: 0.5, markingNote: 'Set by test' });
      expect((await request(app).post(api(`/admin/pyqs/${created.body.data.id}/publish`)).set(asAdmin())).status).toBe(200);
      const wrong = created.body.data.options.find((option: { label: string }) => option.label === 'B');
      const right = created.body.data.options.find((option: { label: string }) => option.label === 'A');
      const check = await request(app).post(api('/practice/check')).send({ pyqQuestionId: created.body.data.id, selectedOptionId: wrong.id, mode: 'PYQ' });
      expect(check.status).toBe(200); expect(check.body.data.points).toBe(-0.5);
      const ok = await request(app).post(api('/practice/check')).send({ pyqQuestionId: created.body.data.id, selectedOptionId: right.id, mode: 'PYQ' });
      expect(ok.body.data.points).toBe(2);
      const stored = await prisma.pYQPaper.findFirstOrThrow({ where: { paperName } });
      expect(pointsFor('PYQ', 'wrong', schemeOf(stored))).toBe(-0.5);
    });
    it('rejects invalid schemes with a 400 and a clear message', async () => {
      const name = `${paperPrefix} invalid`;
      expect((await pyq(name, { marksPerQuestion: 0 })).status).toBe(400);
      expect((await pyq(name, { marksPerQuestion: -1 })).status).toBe(400);
      expect((await pyq(name, { marksPerQuestion: 1, negativeMarks: -0.1 })).status).toBe(400);
      const tooBig = await pyq(name, { marksPerQuestion: 1, negativeMarks: 2 });
      expect(tooBig.status).toBe(400); expect(tooBig.body.error.message).toContain('Negative marks');
      const orphan = await pyq(name, { negativeMarks: 0.5 });
      expect(orphan.status).toBe(400);
      expect(await prisma.pYQPaper.count({ where: { paperName: name } })).toBe(0);
    });
    it('leaves a paper without a scheme when none is given (students then get 1 point per right answer)', async () => {
      const created = await pyq(`${paperPrefix} none`);
      expect(created.status).toBe(201); expect(created.body.data.paper).toMatchObject({ marksPerQuestion: null, negativeMarks: null });
      expect(schemeOf(created.body.data.paper)).toBeNull();
    });
    it('never overwrites an existing scheme silently, but allows an explicit change', async () => {
      const paperName = `${paperPrefix} official`;
      const official = defaultScheme('UPPCS', 'PRELIMS', 'GS-I')!;
      const paper = await prisma.pYQPaper.create({ data: { examinationId, year: 2095, paperName, ...official } });
      const keep = await pyq(paperName); // no scheme supplied: the official one stays
      expect(keep.status).toBe(201); expect(keep.body.data.paper.marksPerQuestion).toBeCloseTo(official.marksPerQuestion);
      const clash = await pyq(paperName, { marksPerQuestion: 1, negativeMarks: 0.25 });
      expect(clash.status).toBe(409); expect(clash.body.error.message).toContain('already has a marking scheme');
      expect((await prisma.pYQPaper.findUniqueOrThrow({ where: { id: paper.id } })).marksPerQuestion).toBeCloseTo(official.marksPerQuestion);
      const same = await pyq(paperName, { marksPerQuestion: official.marksPerQuestion, negativeMarks: official.negativeMarks });
      expect(same.status).toBe(201);
      const changed = await pyq(paperName, { marksPerQuestion: 1, negativeMarks: 0.25, changeScheme: true });
      expect(changed.status).toBe(201); expect(changed.body.data.paper).toMatchObject({ marksPerQuestion: 1, negativeMarks: 0.25 });
    });
    it('sets a scheme on an existing paper that has none, and via PATCH', async () => {
      const paperName = `${paperPrefix} patch`;
      const first = await pyq(paperName); expect(first.status).toBe(201);
      const second = await pyq(paperName, { marksPerQuestion: 1, negativeMarks: 0.33 });
      expect(second.body.data.paper.marksPerQuestion).toBe(1);
      const clash = await request(app).patch(api(`/admin/pyqs/${first.body.data.id}`)).set(asAdmin()).send({ examinationId, year: 2095, paperName, marksPerQuestion: 3 });
      expect(clash.status).toBe(409);
      const patched = await request(app).patch(api(`/admin/pyqs/${first.body.data.id}`)).set(asAdmin()).send({ examinationId, year: 2095, paperName, marksPerQuestion: 3, negativeMarks: 1, changeScheme: true });
      expect(patched.status).toBe(200); expect(patched.body.data.paper.marksPerQuestion).toBe(3);
    });
  });
});
