import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { expect, request, test, type Page } from '@playwright/test';
import { PrismaClient } from '@prisma/client';

/**
 * The article page (B2): why it matters, key facts, connected past questions, practice. Checked in a real browser:
 * no answer key before an answer, jump links and focus, axe, sideways scroll, and that a signed-in answer is saved exactly once
 * (also when the same option is double-clicked and when the response is lost after the server saved it), a visitor's saved never.
 */
const axeSource = createRequire(`${process.cwd()}/apps/web/package.json`).resolve('axe-core/axe.min.js');
const envValue = (name: string) => fs.readFileSync(path.resolve(process.cwd(), '.env'), 'utf8').split(/\r?\n/).find((l) => l.startsWith(`${name}=`))?.slice(name.length + 1).trim().replace(/^["']|["']$/g, '');
const API = 'http://127.0.0.1:4000';
const FORBIDDEN = /correctOptionId|correctLabel|sourceText|reviewer|aiModel|structuredData/;

async function axeViolations(page: Page) {
  await page.addScriptTag({ path: axeSource });
  return page.evaluate(async () => {
    // @ts-expect-error axe is injected above
    const result = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] } });
    return result.violations.map((v: { id: string; impact: string; nodes: { target: string[] }[] }) => `${v.impact} ${v.id}: ${v.nodes.slice(0, 4).map((n) => n.target.join(' ')).join(' | ')}`);
  });
}

const emails: string[] = [];
let articleId = ''; let questionIds: string[] = [];
const db = () => new PrismaClient({ datasourceUrl: envValue('DATABASE_URL') });
const attemptsOf = async (userId: string) => { const client = db(); try { return await client.newsQuestionAttempt.count({ where: { userId } }); } finally { await client.$disconnect(); } };
// Each test uses its own student, so the three screen sizes (run side by side) never count each other's answers.
async function newStudent() {
  const api = await request.newContext({ baseURL: API });
  const stamp = `${Date.now()}${Math.floor(Math.random() * 1000)}`; const email = `article.${stamp}@example.org`; emails.push(email);
  const registered = (await (await api.post('/api/v1/auth/register', { data: { email, password: `Article-Check-${stamp}`, name: 'Article Check' } })).json()).data;
  await api.dispose();
  return { token: registered.token as string, userId: registered.user.id as string };
}

test.describe('Article page', () => {
  test.beforeAll(async () => {
    const client = db();
    try {
      const article = await client.currentAffair.findFirst({ where: { publicationStatus: 'PUBLISHED', status: 'VERIFIED', practiceQuestions: { some: { published: true } } }, include: { practiceQuestions: { where: { published: true }, orderBy: { position: 'asc' } } } });
      test.skip(!article, 'The dev database has no published article with practice questions.');
      articleId = article!.id; questionIds = article!.practiceQuestions.map((q) => q.id);
    } finally { await client.$disconnect(); }
  });
  test.afterAll(async () => {
    if (!emails.length) return;
    const client = db();
    try { await client.user.deleteMany({ where: { email: { in: emails }, role: 'STUDENT' } }); } finally { await client.$disconnect(); }
  });

  const signIn = async (page: Page) => { const student = await newStudent(); await page.addInitScript((t) => localStorage.setItem('affairz_token', t), student.token); return student.userId; };

  test('a visitor reads the article: sections, jump links, no answer key, no saving, axe, no sideways scroll', async ({ page }) => {
    const responses: string[] = []; const consoleErrors: string[] = []; const requested: string[] = []; const failed: string[] = [];
    // A visitor's saved-articles request is answered 401 by design (it is how the page knows they are signed out); that is the only error allowed.
    page.on('console', (m) => { if (m.type() === 'error' && !/status of 401/.test(m.text())) consoleErrors.push(m.text()); });
    page.on('requestfailed', (r) => failed.push(r.url()));
    page.on('request', (r) => requested.push(r.url()));
    page.on('response', async (r) => { if (/\/api\/v1\/news\/[0-9a-f-]{36}(\/similar-pyqs)?$/.test(r.url())) responses.push(await r.text()); });
    await page.goto(`/news/${articleId}`);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Practice this article' })).toBeVisible();
    for (const body of responses) expect(body).not.toMatch(FORBIDDEN);
    expect(await page.locator('h1').count()).toBe(1);

    const nav = page.getByRole('navigation', { name: 'On this page' });
    await expect(nav).toBeVisible();
    await nav.getByRole('link', { name: 'Practice' }).click();
    await expect(page.getByRole('heading', { name: 'Practice this article' })).toBeFocused();
    expect(new URL(page.url()).hash).toBe('');
    // The sticky bar must not cover the heading that was jumped to.
    const bar = (await nav.boundingBox())!; const heading = (await page.getByRole('heading', { name: 'Practice this article' }).boundingBox())!;
    expect(heading.y).toBeGreaterThanOrEqual(bar.y + bar.height - 1);

    const first = page.getByRole('button', { name: /^Option A/ }).first();
    await first.click();
    await expect(page.getByRole('status').filter({ hasText: /Correct\.|Not quite\./ }).first()).toBeVisible();
    expect(requested.some((url) => url.includes('/practice/ca-attempts'))).toBe(false);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    expect(await axeViolations(page)).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(failed).toEqual([]);
    expect(requested.filter((url) => !/^(http:\/\/(127\.0\.0\.1|localhost):\d+)\//.test(url) && !url.startsWith('data:') && !url.startsWith('blob:'))).toEqual([]);
  });

  test('a signed-in answer is saved exactly once, including a double click', async ({ page }) => {
    const userId = await signIn(page);
    await page.goto(`/news/${articleId}`);
    const practice = page.locator('#article-practice');
    const option = practice.getByRole('button', { name: /^Option B/ }).first();
    await option.dblclick();
    await expect(practice.getByRole('status').first()).toBeVisible();
    expect(await attemptsOf(userId)).toBe(1);
    for (const label of ['A', 'B', 'C', 'D']) await expect(practice.getByRole('button', { name: new RegExp(`^Option ${label}`) }).first()).toBeDisabled();
  });

  test('when the response is lost after the server saved the answer, the retry does not save it again', async ({ page }) => {
    const userId = await signIn(page);
    const before = await attemptsOf(userId);
    let lost = false;
    await page.route('**/practice/ca-attempts', async (route) => {
      if (lost) return route.continue();
      lost = true;
      await route.fetch();       // the server saves the answer...
      await route.abort('failed'); // ...but the page never hears back
    });
    await page.goto(`/news/${articleId}`);
    const practice = page.locator('#article-practice');
    await practice.getByRole('button', { name: /^Option C/ }).first().click();
    await expect(practice.getByRole('alert').first()).toBeVisible();
    expect(await attemptsOf(userId)).toBe(before + 1);
    await practice.getByRole('button', { name: 'Try again' }).click();
    await expect(practice.getByRole('status').first()).toBeVisible();
    expect(await attemptsOf(userId)).toBe(before + 1);
  });
});
