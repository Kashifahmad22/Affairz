import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { expect, request, test, type Page } from '@playwright/test';
import { PrismaClient } from '@prisma/client';

/**
 * The Today home page (B1): one explained next step under the hero, chosen by fixed rules from the student's own progress and the newest
 * edition. Checked in a real browser for a visitor, for a student with a weak subject, and when the progress request fails;
 * plus keyboard use, theme, sideways scroll, axe and third-party requests.
 */
const axeSource = createRequire(`${process.cwd()}/apps/web/package.json`).resolve('axe-core/axe.min.js');
const envValue = (name: string) => fs.readFileSync(path.resolve(process.cwd(), '.env'), 'utf8').split(/\r?\n/).find((l) => l.startsWith(`${name}=`))?.slice(name.length + 1).trim().replace(/^["']|["']$/g, '');
const API = 'http://127.0.0.1:4000';

async function axeViolations(page: Page) {
  await page.addScriptTag({ path: axeSource });
  return page.evaluate(async () => {
    // @ts-expect-error axe is injected above
    const result = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] } });
    return result.violations.map((v: { id: string; impact: string; nodes: { target: string[] }[] }) => `${v.impact} ${v.id}: ${v.nodes.slice(0, 4).map((n) => n.target.join(' ')).join(' | ')}`);
  });
}

const emails: string[] = [];
let weakToken = '';
let weakSubject = '';
let weakCounts = { correct: 0, scored: 0 };

test.describe('Today home page', () => {
  test.beforeAll(async () => {
    const api = await request.newContext({ baseURL: API });
    const stamp = Date.now();
    const email = `today.${stamp}@example.org`; emails.push(email);
    weakToken = (await (await api.post('/api/v1/auth/register', { data: { email, password: `Today-Check-${stamp}`, name: 'Today Check' } })).json()).data.token;
    // Answer the sampled magazine questions wrongly, on purpose. The subject a question is SHOWN under in a practice set is not always the one its
    // answer is COUNTED under (an article with several subjects counts toward its alphabetically first, D3), so the student's weakest subject is
    // read back from the progress response, by the same rule Today uses, instead of being predicted from the practice set.
    const questions = (await (await api.get('/api/v1/practice/session?source=CA&count=50')).json()).data.questions as { id: string; subject: string | null; options: { label: string }[] }[];
    for (const q of questions.filter((item) => item.subject)) {
      const key = (await (await api.post('/api/v1/practice/ca-check', { data: { questionId: q.id, label: 'A' } })).json()).data.correctOptionId as string;
      const wrong = q.options.find((o) => o.label !== key)!.label;
      await api.post('/api/v1/practice/ca-attempts', { data: { questionId: q.id, label: wrong }, headers: { Authorization: `Bearer ${weakToken}` } });
    }
    const progress = (await (await api.get('/api/v1/practice/progress?tzOffset=330', { headers: { Authorization: `Bearer ${weakToken}` } })).json()).data;
    const scored = (r: { correct: number; wrong: number }) => r.correct + r.wrong;
    const weak = (progress.bySubject as { subject: string; correct: number; wrong: number }[])
      .filter((r) => r.subject !== 'Unclassified' && scored(r) >= 5 && r.correct * 100 < 60 * scored(r))
      .sort((x, y) => x.correct * scored(y) - y.correct * scored(x) || scored(y) - scored(x) || x.subject.localeCompare(y.subject))[0];
    test.skip(!weak, 'The dev database has no subject with five counted practice answers.');
    weakSubject = weak!.subject; weakCounts = { correct: weak!.correct, scored: scored(weak!) };
    await api.dispose();
  });
  test.afterAll(async () => {
    if (emails.length === 0) return;
    const db = new PrismaClient({ datasourceUrl: envValue('DATABASE_URL') });
    try { await db.user.deleteMany({ where: { email: { in: emails }, role: 'STUDENT' } }); } finally { await db.$disconnect(); }
  });

  const signIn = (page: Page) => page.addInitScript((t) => localStorage.setItem('affairz_token', t), weakToken);
  const step = (page: Page) => page.getByRole('region', { name: /./ }).filter({ has: page.locator('#next-step-title') });

  test('a visitor sees one explained step right under the hero, and its link opens a real page', async ({ page }) => {
    await page.goto('/');
    const hero = page.locator('main section').first();
    await expect(page.locator('#next-step-title')).toBeVisible();
    const region = step(page);
    await expect(hero.locator('xpath=following-sibling::*[1]')).toHaveAttribute('data-rule', /latest-edition|patterns/);
    const action = region.getByRole('link');
    await expect(action).toHaveCount(1);
    const href = (await action.getAttribute('href'))!;
    expect(href).toMatch(/^\/(news\/edition\/[a-z-]+\/\d{4}-\d{2}-\d{2}|patterns)$/);
    await expect(page.getByRole('link', { name: 'Explore current affairs' })).toBeVisible();
    await action.click();
    await expect(page).toHaveURL(new RegExp(`${href}$`));
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  });

  test('a student with a weak subject is told the numbers and sent to practice that subject', async ({ page }) => {
    await signIn(page);
    await page.goto('/');
    await expect(page.locator('#next-step-title')).toHaveText(`Practise ${weakSubject}`);
    await expect(step(page).getByText(`You answered ${weakCounts.correct} of ${weakCounts.scored} ${weakSubject} questions correctly. A short set will help.`)).toBeVisible();
    await step(page).getByRole('link', { name: 'Practise 10 questions' }).click();
    await expect(page).toHaveURL(/\/practice\?source=MIXED&count=10&subjectId=[0-9a-f-]{36}$/);
    await expect(page.getByLabel('Subject')).toHaveValue(/[0-9a-f-]{36}/);
  });

  test('still shows a step, and the rest of the page, when the progress request fails', async ({ page }) => {
    await signIn(page);
    await page.route('**/practice/progress*', (route) => route.fulfill({ status: 500, contentType: 'application/json', body: '{"success":false,"error":{"message":"boom"}}' }));
    await page.goto('/');
    await expect(page.locator('#next-step-title')).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Ways to study' })).toBeVisible();
  });

  test('keyboard: Tab reaches the step, Enter follows it, and focus is visible', async ({ page }) => {
    await page.goto('/');
    const action = step(page).getByRole('link');
    await expect(action).toBeVisible();
    for (let i = 0; i < 40 && !(await action.evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press('Tab');
    await expect(action).toBeFocused();
    expect(await action.evaluate((el) => { const s = getComputedStyle(el); return s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0; })).toBe(true);
    const href = (await action.getAttribute('href'))!;
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(new RegExp(`${href}$`));
  });

  for (const theme of ['light', 'dark'] as const) {
    test(`${theme} theme: no sideways scroll, no axe violations, no third-party request`, async ({ page }) => {
      await signIn(page);
      await page.addInitScript((t) => { if (t === 'dark') localStorage.setItem('affairz_theme', 'dark'); }, theme);
      const hosts = new Set<string>();
      page.on('request', (r) => { if (r.url().startsWith('http')) hosts.add(new URL(r.url()).host); });
      await page.goto('/');
      await expect(page.locator('#next-step-title')).toBeVisible();
      await page.waitForLoadState('networkidle');
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme === 'dark' ? 'dark' : /.*/);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      expect(await axeViolations(page)).toEqual([]);
      expect([...hosts].filter((h) => !['127.0.0.1:5173', '127.0.0.1:4000', 'localhost:4000'].includes(h))).toEqual([]);
    });
  }

  test('shows a placeholder while the editions load, then the step', async ({ page }) => {
    await page.route('**/news/editions*', async (route) => { await new Promise((r) => setTimeout(r, 1200)); await route.continue(); });
    await page.goto('/');
    await expect(page.locator('[aria-busy="true"]')).toBeVisible();
    await expect(page.locator('#next-step-title')).toBeVisible();
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
  });
});
