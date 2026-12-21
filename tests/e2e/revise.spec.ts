import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { expect, request, test, type Page } from '@playwright/test';
import { PrismaClient } from '@prisma/client';

/**
 * Revision (B4): a signed-in student's one open mistake, the revise pass that saves nothing and clears it on this device, saving and
 * unsaving an article, and adding a key fact to revision and seeing it in the Saved facts deck. The mistake is created through the
 * API (a right then a wrong answer to one question) so the test does not depend on how a practice set happens to go.
 */
const axeSource = createRequire(`${process.cwd()}/apps/web/package.json`).resolve('axe-core/axe.min.js');
const envValue = (name: string) => fs.readFileSync(path.resolve(process.cwd(), '.env'), 'utf8').split(/\r?\n/).find((l) => l.startsWith(`${name}=`))?.slice(name.length + 1).trim().replace(/^["']|["']$/g, '');
const API = 'http://127.0.0.1:4000';
const FORBIDDEN = /"(correctOptionId|correctLabel|explanationEn|sourceText|structuredData)"/;

async function axeViolations(page: Page, skip: string[] = []) {
  await page.addScriptTag({ path: axeSource });
  return page.evaluate(async (skipped) => {
    // @ts-expect-error axe is injected above
    const result = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] }, rules: Object.fromEntries(skipped.map((id: string) => [id, { enabled: false }])) });
    return result.violations.map((v: { id: string; impact: string; nodes: { target: string[] }[] }) => `${v.impact} ${v.id}: ${v.nodes.slice(0, 4).map((n) => n.target.join(' ')).join(' | ')}`);
  }, skip);
}

const emails: string[] = [];
const db = () => new PrismaClient({ datasourceUrl: envValue('DATABASE_URL') });
async function newStudent() {
  const api = await request.newContext({ baseURL: API });
  const stamp = `${Date.now()}${Math.floor(Math.random() * 1000)}`; const email = `revise.${stamp}@example.org`; emails.push(email);
  const registered = (await (await api.post('/api/v1/auth/register', { data: { email, password: `Revise-Check-${stamp}`, name: 'Revise Check' } })).json()).data;
  await api.dispose();
  return { token: registered.token as string, userId: registered.user.id as string };
}
const answerWith = (page: Page, key: string) => expect(async () => { await page.keyboard.press(key); await expect(page.getByRole('status').first()).toBeVisible({ timeout: 1500 }); }).toPass({ timeout: 10000 });
const noSideScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

test.describe('Revision', () => {
  test.afterAll(async () => {
    if (!emails.length) return;
    const client = db();
    try { await client.user.deleteMany({ where: { email: { in: emails }, role: 'STUDENT' } }); } finally { await client.$disconnect(); }
  });

  test('mistake to revise, saved article, saved fact', async ({ page }) => {
    const student = await newStudent();
    const api = await request.newContext({ baseURL: API, extraHTTPHeaders: { Authorization: `Bearer ${student.token}` } });
    const session = (await (await api.get('/api/v1/practice/session?source=CA&count=5')).json()).data.questions as { id: string; options: { label: string }[] }[];
    test.skip(!session.length, 'The dev database has no published current-affairs question.');
    const question = session[0]!;
    // Answer A, then B: the later one is what counts. Whichever is wrong leaves one open mistake; the other label is the right one.
    const first = (await (await api.post('/api/v1/practice/ca-attempts', { data: { questionId: question.id, label: 'A' } })).json()).data;
    const wrongLabel = first.outcome === 'correct' ? 'B' : 'A';
    if (first.outcome === 'correct') await api.post('/api/v1/practice/ca-attempts', { data: { questionId: question.id, label: 'B' } });
    const rightLabel = (await (await api.post('/api/v1/practice/ca-check', { data: { questionId: question.id, label: wrongLabel } })).json()).data.correctOptionId as string;
    expect(rightLabel).not.toBe(wrongLabel);
    const articles = (await (await api.get('/api/v1/news/study?limit=100')).json()).data as { id: string; headlineEn: string; importantFacts?: string[] }[];
    const withFacts = articles.find((a) => Array.isArray(a.importantFacts) && a.importantFacts.length > 0);
    const anyArticle = articles[0]!;

    await page.addInitScript((t) => localStorage.setItem('affairz_token', t), student.token);
    const requested: string[] = []; const consoleErrors: string[] = []; const mistakeBodies: string[] = [];
    page.on('request', (r) => requested.push(r.url()));
    page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
    page.on('response', async (r) => { if (/\/practice\/mistakes\?/.test(r.url())) mistakeBodies.push(await r.text()); });

    // 1. The mistake appears, with an overview count and no answer key anywhere.
    await page.goto('/study?tab=mistakes');
    await expect(page.getByRole('listitem').first()).toBeVisible();
    await expect(page.getByRole('region', { name: 'Your revision' })).toContainText('1 mistake to revise');
    expect(mistakeBodies.length).toBeGreaterThan(0); for (const body of mistakeBodies) expect(body).not.toMatch(FORBIDDEN);
    expect(await noSideScroll(page)).toBe(true);
    expect(await axeViolations(page)).toEqual([]);

    // 2. Revise from the keyboard: right answer, nothing saved, cleared on this device.
    const before = requested.length;
    const revise = page.getByRole('button', { name: 'Revise these (1)' });
    await revise.focus(); await page.keyboard.press('Enter');
    await expect(page.getByText('Review 1 of 1')).toBeVisible();
    expect(await page.locator('body').innerText()).not.toMatch(/correct answer is|Answer: /);
    await answerWith(page, rightLabel.toLowerCase());
    await expect(page.locator('[data-next]')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: 'Review finished' })).toBeFocused();
    await page.getByRole('button', { name: 'Back to your results' }).click();
    await expect(page.getByText('You cleared 1 of 1. Cleared items are remembered on this device.')).toBeVisible();
    await expect(page.getByText(/No mistakes to revise/)).toBeVisible();
    expect(requested.slice(before).filter((url) => /\/practice\/(ca-attempts|attempts)/.test(url))).toEqual([]);
    const client = db();
    try { expect(await client.newsQuestionAttempt.count({ where: { userId: student.userId } })).toBe(first.outcome === 'correct' ? 2 : 1); } finally { await client.$disconnect(); }
    await page.reload(); await expect(page.getByText(/No mistakes to revise/)).toBeVisible();
    await expect(page.getByRole('region', { name: 'Your revision' })).toContainText('0 mistakes to revise');

    // 3. Save and unsave an article.
    await page.goto(`/news/${anyArticle.id}`);
    await page.getByRole('button', { name: 'Save article' }).click(); await expect(page.getByRole('button', { name: 'Saved' })).toBeVisible();
    await page.goto('/study?tab=saved');
    await expect(page.getByRole('heading', { name: 'Saved articles (1)' })).toBeVisible();
    await expect(page.getByRole('link', { name: anyArticle.headlineEn })).toBeVisible();
    expect(await noSideScroll(page)).toBe(true); expect(await axeViolations(page)).toEqual([]);
    await page.getByRole('button', { name: `Remove saved article: ${anyArticle.headlineEn}` }).click();
    await expect(page.getByText(/Nothing saved yet\. Use Save on an article or a question\./)).toBeVisible();

    // 4. Add a key fact to revision, keep it after a reload, and study it from the Saved facts deck.
    if (withFacts) {
      await page.goto(`/news/${withFacts.id}`);
      const add = page.getByRole('button', { name: /^Add to revision/ }).first();
      await add.click(); await expect(add).toHaveAttribute('aria-pressed', 'true');
      await page.reload(); await expect(page.getByRole('button', { name: /^Add to revision/ }).first()).toHaveAttribute('aria-pressed', 'true');
      await page.goto('/study'); await page.getByRole('button', { name: /^Saved facts \(1\)/ }).click();
      await expect(page.getByText('Card 1 of 1', { exact: false })).toBeVisible();
      expect(await noSideScroll(page)).toBe(true);
      // Known, older finding on the Flashcards card (not part of B4): its "Flip card" label does not contain the visible text. Everything else must be clean.
      expect(await axeViolations(page, ['label-content-name-mismatch'])).toEqual([]);
      await page.getByRole('button', { name: 'Remove from saved facts' }).click();
      await expect(page.getByText(/No saved facts yet/)).toBeVisible();
    }
    expect(consoleErrors).toEqual([]);
    expect(requested.filter((url) => !/^http:\/\/(127\.0\.0\.1|localhost):\d+\//.test(url) && !url.startsWith('data:') && !url.startsWith('blob:'))).toEqual([]);
    await api.dispose();
  });

  test('a visitor sees sign-in prompts, no overview and no requests for private lists', async ({ page }) => {
    const requested: string[] = [];
    page.on('request', (r) => requested.push(r.url()));
    await page.goto('/study?tab=mistakes'); await expect(page.getByText(/Sign in to see the questions you got wrong/)).toBeVisible();
    await expect(page.getByRole('region', { name: 'Your revision' })).toHaveCount(0);
    await page.getByRole('tab', { name: 'Saved' }).click(); await expect(page.getByText(/Sign in to see the articles and questions you saved/)).toBeVisible();
    expect(await axeViolations(page)).toEqual([]);
    expect(requested.filter((url) => /\/practice\/mistakes|\/bookmarks/.test(url))).toEqual([]);
  });
});
