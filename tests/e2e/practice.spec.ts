import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { expect, request, test, type Page } from '@playwright/test';
import { PrismaClient } from '@prisma/client';

/**
 * Practice and Solve (B3): a whole set from the keyboard, the result screen's numbers against what the server recorded, Review mistakes
 * (nothing saved, answers shown only after answering again), a visitor's set, axe, sideways scroll and no answer key before an answer.
 */
const axeSource = createRequire(`${process.cwd()}/apps/web/package.json`).resolve('axe-core/axe.min.js');
const envValue = (name: string) => fs.readFileSync(path.resolve(process.cwd(), '.env'), 'utf8').split(/\r?\n/).find((l) => l.startsWith(`${name}=`))?.slice(name.length + 1).trim().replace(/^["']|["']$/g, '');
const API = 'http://127.0.0.1:4000';
const FORBIDDEN = /"(correctOptionId|correctLabel|explanationEn)"/;

async function axeViolations(page: Page) {
  await page.addScriptTag({ path: axeSource });
  return page.evaluate(async () => {
    // @ts-expect-error axe is injected above
    const result = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] } });
    return result.violations.map((v: { id: string; impact: string; nodes: { target: string[] }[] }) => `${v.impact} ${v.id}: ${v.nodes.slice(0, 4).map((n) => n.target.join(' ')).join(' | ')}`);
  });
}

const emails: string[] = [];
const db = () => new PrismaClient({ datasourceUrl: envValue('DATABASE_URL') });
async function newStudent() {
  const api = await request.newContext({ baseURL: API });
  const stamp = `${Date.now()}${Math.floor(Math.random() * 1000)}`; const email = `practice.${stamp}@example.org`; emails.push(email);
  const registered = (await (await api.post('/api/v1/auth/register', { data: { email, password: `Practice-Check-${stamp}`, name: 'Practice Check' } })).json()).data;
  await api.dispose();
  return { token: registered.token as string, userId: registered.user.id as string };
}
// A key pressed the instant a question appears can land before its listener is attached; press until the answer shows.
const answerWith = (page: Page, key: string) => expect(async () => { await page.keyboard.press(key); await expect(page.getByRole('status').first()).toBeVisible({ timeout: 1500 }); }).toPass({ timeout: 10000 });
const caAttempts = async (userId: string) => { const client = db(); try { return await client.newsQuestionAttempt.count({ where: { userId } }); } finally { await client.$disconnect(); } };
const progress = async (token: string) => { const api = await request.newContext({ baseURL: API, extraHTTPHeaders: { Authorization: `Bearer ${token}` } }); try { return (await (await api.get('/api/v1/practice/progress?tzOffset=330')).json()).data; } finally { await api.dispose(); } };

test.describe('Practice and Solve results', () => {
  test.afterAll(async () => {
    if (!emails.length) return;
    const client = db();
    try { await client.user.deleteMany({ where: { email: { in: emails }, role: 'STUDENT' } }); } finally { await client.$disconnect(); }
  });

  test('a signed-in set played from the keyboard: result numbers match the server, review saves nothing', async ({ page }) => {
    const student = await newStudent();
    await page.addInitScript((t) => localStorage.setItem('affairz_token', t), student.token);
    const bodies: string[] = []; const consoleErrors: string[] = []; const failed: string[] = []; const requested: string[] = [];
    page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
    page.on('requestfailed', (r) => failed.push(r.url()));
    page.on('request', (r) => requested.push(r.url()));
    page.on('response', async (r) => { if (/\/practice\/session\?/.test(r.url())) bodies.push(await r.text()); });
    await page.goto('/practice?source=CA&count=5');
    const start = page.getByRole('button', { name: /^Start/ });
    await start.focus(); await page.keyboard.press('Enter');
    await expect(page.getByText('Question 1 of 5')).toBeVisible();
    for (const body of bodies) expect(body).not.toMatch(FORBIDDEN);
    await expect(page.getByText(/Keyboard: press 1–4 or A–D/)).toBeVisible();

    // Answer 1 and 2 from the keyboard, skip 3 with the button, answer the rest.
    for (let i = 1; i <= 5; i += 1) {
      await expect(page.getByText(`Question ${i} of 5`)).toBeVisible();
      if (i === 3) { await page.getByRole('button', { name: 'Skip this question' }).click(); continue; }
      await answerWith(page, i % 2 ? 'a' : '2');
      await expect(page.locator('[data-next]')).toBeFocused();
      await page.keyboard.press(i === 5 ? 'Enter' : 'n');
    }
    await expect(page.getByText('Set complete')).toBeFocused();
    const shown = (await page.locator('p.font-display').innerText()).split('/').map((x) => Number(x.trim()));
    const summary = await progress(student.token);
    expect(shown[1]).toBe(5);
    expect(shown[0]).toBe(summary.practice.correct);
    const pointsLine = await page.getByText(/% of the questions you answered were right/).innerText();
    expect(pointsLine).toContain(`${summary.practice.points} point`);
    // Four answers and one skip are each saved once.
    expect(await caAttempts(student.userId)).toBe(5);

    const wrongOrSkipped = 5 - shown[0]!;
    const review = page.getByRole('button', { name: new RegExp(`^Review mistakes \\(${wrongOrSkipped}\\)`) });
    await expect(review).toBeVisible();
    await expect(page.getByRole('button', { name: /^Review flagged/ })).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    expect(await axeViolations(page)).toEqual([]);

    const before = requested.length;
    await review.focus(); await page.keyboard.press('Enter');
    await expect(page.getByText(`Review 1 of ${wrongOrSkipped}`)).toBeVisible();
    expect(await page.locator('body').innerText()).not.toMatch(/correct answer is|Answer: /);
    for (let i = 1; i <= wrongOrSkipped; i += 1) {
      await answerWith(page, '1');
      await page.keyboard.press('Enter');
    }
    await expect(page.getByRole('heading', { name: 'Review finished' })).toBeFocused();
    expect(await axeViolations(page)).toEqual([]);
    await page.getByRole('button', { name: 'Back to your results' }).click();
    await expect(review).toBeFocused();
    expect(requested.slice(before).filter((url) => /\/practice\/(ca-attempts|attempts)/.test(url))).toEqual([]);
    expect(await caAttempts(student.userId)).toBe(5);
    expect(consoleErrors).toEqual([]); expect(failed).toEqual([]);
    expect(requested.filter((url) => !/^http:\/\/(127\.0\.0\.1|localhost):\d+\//.test(url) && !url.startsWith('data:') && !url.startsWith('blob:'))).toEqual([]);
  });

  test('a visitor can play a set and see the result; nothing is saved', async ({ page }) => {
    const requested: string[] = []; const consoleErrors: string[] = [];
    page.on('request', (r) => requested.push(r.url()));
    page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
    await page.goto('/practice?source=CA&count=5');
    await page.getByRole('button', { name: /^Start/ }).click();
    await expect(page.getByText('Question 1 of 5')).toBeVisible();
    await answerWith(page, 'a');
    await page.keyboard.press('n');
    await page.getByRole('button', { name: 'End this set' }).click();
    await expect(page.getByText('Set complete')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Create an account' })).toBeVisible();
    expect(requested.some((url) => /\/practice\/(ca-attempts|attempts)/.test(url))).toBe(false);
    expect(await axeViolations(page)).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('a set that is ended before any answer shows a message, not a score', async ({ page }) => {
    await page.goto('/practice?source=CA&count=5');
    await page.getByRole('button', { name: /^Start/ }).click();
    await page.getByRole('button', { name: 'End this set' }).click();
    await expect(page.getByText(/no score yet/)).toBeVisible();
    await expect(page.locator('p.font-display')).toHaveCount(0);
  });

  test('Solve: a set from the keyboard ends with marks that match what the server recorded', async ({ page }) => {
    const student = await newStudent();
    await page.addInitScript((t) => localStorage.setItem('affairz_token', t), student.token);
    const api = await request.newContext({ baseURL: API });
    const first = (await (await api.get('/api/v1/practice/next')).json()).data;
    await api.dispose();
    test.skip(!first.question, 'The dev database has no published past question to solve.');
    const bodies: string[] = [];
    page.on('response', async (r) => { if (/\/practice\/next/.test(r.url())) bodies.push(await r.text()); });
    await page.goto('/pyqs/solve');
    await expect(page.getByText(/Question 1 of \d+/)).toBeVisible();
    expect(bodies.join('')).not.toMatch(FORBIDDEN);
    await expect(page.getByText(/Solve mode: marked like the exam/)).toBeVisible();
    await answerWith(page, 'a');
    await expect(page.locator('[data-next]')).toBeFocused();
    await page.keyboard.press('n');
    await expect(page.getByText(/Question 2 of \d+/)).toBeVisible();
    await page.getByRole('button', { name: 'End this set' }).click();
    await expect(page.getByRole('heading', { name: 'You have finished this set.' })).toBeFocused();
    const line = await page.getByText(/^You scored .* marks\.$/).innerText();
    const marks = Number(line.replace('You scored ', '').replace(' marks.', '').replace('−', '-').replace('+', ''));
    const server = await progress(student.token);
    expect(marks).toBeCloseTo(server.pyq.points, 2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    expect(await axeViolations(page)).toEqual([]);
  });
});
