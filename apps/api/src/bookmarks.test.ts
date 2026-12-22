import bcrypt from 'bcryptjs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { prisma } from './lib/prisma';
import { app } from './server';

/**
 * B4.0 characterisation of the saved-items (bookmarks) API as it behaves today. These tests pin current behaviour so later revision
 * work can be checked against it; they do not describe anything new.
 */
const suffix = `bookmarks-${Date.now()}`;
const paperName = `Bookmarks Paper ${suffix}`;
const password = 'bookmarks-password-123';
let examinationId = '';
const ids = { admin: '', student: '', other: '' };
const tokens = { admin: '', student: '', other: '' };
const newsIds: string[] = [];
const questionIds: string[] = [];
const as = (who: keyof typeof tokens) => ({ Authorization: `Bearer ${tokens[who]}` });
const api = (path: string) => `/api/v1${path}`;

async function news(publish = true) {
  const response = await request(app).post(api('/admin/news')).set(as('admin')).send({ headlineEn: `Bookmark news ${suffix}`, summaryEn: 'Summary', contentEn: 'Content', sourceName: 'Bookmark source', publishedAt: new Date().toISOString() });
  expect(response.status).toBe(201); newsIds.push(response.body.data.id);
  if (publish) expect((await request(app).post(api(`/admin/news/${response.body.data.id}/publish`)).set(as('admin'))).status).toBe(200);
  return response.body.data.id as string;
}
async function question(publish = true) {
  const response = await request(app).post(api('/admin/pyqs')).set(as('admin')).send({ examinationId, year: 2095, paperName, questionEn: `Bookmark question ${suffix}`, options: [{ label: 'A', textEn: 'Option A' }, { label: 'B', textEn: 'Option B' }], correctLabel: 'B' });
  expect(response.status).toBe(201); questionIds.push(response.body.data.id);
  if (publish) expect((await request(app).post(api(`/admin/pyqs/${response.body.data.id}/publish`)).set(as('admin'))).status).toBe(200);
  return response.body.data.id as string;
}
const save = (who: keyof typeof tokens, type: 'news' | 'pyq', id: string) => request(app).post(api('/bookmarks')).set(as(who)).send({ type, id });
const list = async (who: keyof typeof tokens) => (await request(app).get(api('/bookmarks')).set(as(who))).body.data as { news: { currentAffairId: string; createdAt: string }[]; pyqs: { pyqQuestionId: string; createdAt: string }[] };

describe('bookmarks API (characterisation)', () => {
  beforeAll(async () => {
    examinationId = (await prisma.examination.findUniqueOrThrow({ where: { code: 'UPPCS' } })).id;
    const passwordHash = await bcrypt.hash(password, 4);
    for (const [who, role] of [['admin', 'ADMIN'], ['student', 'STUDENT'], ['other', 'STUDENT']] as const) {
      ids[who] = (await prisma.user.create({ data: { email: `${who}-${suffix}@example.com`, name: `Bookmarks ${who}`, passwordHash, role } })).id;
      tokens[who] = (await request(app).post(api('/auth/login')).send({ email: `${who}-${suffix}@example.com`, password })).body.data.token;
    }
  });
  afterAll(async () => {
    await prisma.currentAffair.deleteMany({ where: { id: { in: newsIds } } });
    await prisma.pYQQuestion.deleteMany({ where: { id: { in: questionIds } } });
    await prisma.pYQPaper.deleteMany({ where: { paperName } });
    await prisma.user.deleteMany({ where: { id: { in: Object.values(ids) } } });
    await prisma.$disconnect();
  });

  it('requires sign-in for every bookmark route', async () => {
    const id = await news();
    expect((await request(app).get(api('/bookmarks'))).status).toBe(401);
    expect((await request(app).post(api('/bookmarks')).send({ type: 'news', id })).status).toBe(401);
    expect((await request(app).delete(api(`/bookmarks/news/${id}`))).status).toBe(401);
  });

  it('saves an article and a past question, lists each under its own key, and removes them with 204', async () => {
    const articleId = await news(); const questionId = await question();
    expect((await save('student', 'news', articleId)).status).toBe(201);
    expect((await save('student', 'pyq', questionId)).status).toBe(201);
    const saved = await list('student');
    expect(saved.news.map((row) => row.currentAffairId)).toContain(articleId);
    expect(saved.pyqs.map((row) => row.pyqQuestionId)).toContain(questionId);
    expect((await request(app).delete(api(`/bookmarks/news/${articleId}`)).set(as('student'))).status).toBe(204);
    expect((await request(app).delete(api(`/bookmarks/pyq/${questionId}`)).set(as('student'))).status).toBe(204);
    const after = await list('student');
    expect(after.news.map((row) => row.currentAffairId)).not.toContain(articleId);
    expect(after.pyqs.map((row) => row.pyqQuestionId)).not.toContain(questionId);
  });

  it('answers a second save of the same item with 409 and keeps one row', async () => {
    const articleId = await news(); const questionId = await question();
    expect((await save('student', 'news', articleId)).status).toBe(201);
    expect((await save('student', 'news', articleId)).status).toBe(409);
    expect((await save('student', 'pyq', questionId)).status).toBe(201);
    expect((await save('student', 'pyq', questionId)).status).toBe(409);
    const saved = await list('student');
    expect(saved.news.filter((row) => row.currentAffairId === articleId)).toHaveLength(1);
    expect(saved.pyqs.filter((row) => row.pyqQuestionId === questionId)).toHaveLength(1);
  });

  it('answers removing something that is not saved with 404', async () => {
    const articleId = await news();
    expect((await request(app).delete(api(`/bookmarks/news/${articleId}`)).set(as('student'))).status).toBe(404);
  });

  it('lists the newest saved item first', async () => {
    const first = await news(); const second = await news();
    expect((await save('student', 'news', first)).status).toBe(201);
    await new Promise((resolve) => setTimeout(resolve, 15));
    expect((await save('student', 'news', second)).status).toBe(201);
    const order = (await list('student')).news.map((row) => row.currentAffairId);
    expect(order.indexOf(second)).toBeLessThan(order.indexOf(first));
  });

  it('keeps one student\'s saved items private from another', async () => {
    const articleId = await news(); const questionId = await question();
    await save('student', 'news', articleId); await save('student', 'pyq', questionId);
    const other = await list('other');
    expect(other.news.map((row) => row.currentAffairId)).not.toContain(articleId);
    expect(other.pyqs.map((row) => row.pyqQuestionId)).not.toContain(questionId);
    expect((await request(app).delete(api(`/bookmarks/news/${articleId}`)).set(as('other'))).status).toBe(404);
    expect((await list('student')).news.map((row) => row.currentAffairId)).toContain(articleId);
  });

  it('refuses to save unpublished content and drops saved content that is later archived', async () => {
    expect((await save('student', 'news', await news(false))).status).toBe(404);
    expect((await save('student', 'pyq', await question(false))).status).toBe(404);
    const articleId = await news();
    expect((await save('student', 'news', articleId)).status).toBe(201);
    await prisma.currentAffair.update({ where: { id: articleId }, data: { publicationStatus: 'ARCHIVED' } });
    expect((await list('student')).news.map((row) => row.currentAffairId)).not.toContain(articleId);
  });

  it('rejects a malformed type or id with 400', async () => {
    expect((await request(app).post(api('/bookmarks')).set(as('student')).send({ type: 'video', id: await news() })).status).toBe(400);
    expect((await request(app).post(api('/bookmarks')).set(as('student')).send({ type: 'news', id: 'not-a-uuid' })).status).toBe(400);
  });
});
