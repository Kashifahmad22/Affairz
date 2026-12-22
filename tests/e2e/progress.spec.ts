import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { expect, request, test, type Page } from '@playwright/test';
import { PrismaClient } from '@prisma/client';

/**
 * Progress Insights (B5): the Study "My progress" tab for a visitor, a new student and a student with saved answers. The answers are created
 * through the API (some right, some wrong, one retried) and every number on screen is compared with what the server recorded, so the test does
 * not depend on how a practice set happens to go. Also the keyboard path to the tab, no sideways scroll, axe, no console errors and no
 * third-party requests.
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
const noSideScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
const watch = (page: Page) => {
  const requested: string[] = []; const consoleErrors: string[] = [];
  page.on('request', (r) => requested.push(r.url())); page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
  return { requested, consoleErrors, thirdParty: () => requested.filter((url) => !/^http:\/\/(127\.0\.0\.1|localhost):\d+\//.test(url) && !url.startsWith('data:') && !url.startsWith('blob:')) };
};

const emails: string[] = [];
async function newStudent() {
  const api = await request.newContext({ baseURL: API });
  const stamp = `${Date.now()}${Math.floor(Math.random() * 1000)}`; const email = `progress.${stamp}@example.org`; emails.push(email);
  const registered = (await (await api.post('/api/v1/auth/register', { data: { email, password: `Progress-Check-${stamp}`, name: 'Progress Check' } })).json()).data;
  await api.dispose();
  return registered.token as string;
}
type Tally = { attempted: number; correct: number; wrong: number; skipped: number; unscored: number };
type Progress = { totals: Tally; repeats: number; streak: { current: number; best: number }; bySubject: (Tally & { subject: string })[] };

test.describe('Progress Insights', () => {
  test.afterAll(async () => {
    if (!emails.length) return;
    const db = new PrismaClient({ datasourceUrl: envValue('DATABASE_URL') });
    try { await db.user.deleteMany({ where: { email: { in: emails }, role: 'STUDENT' } }); } finally { await db.$disconnect(); }
  });

  test('a visitor is asked to sign in, still sees device flashcards, and no account progress is requested', async ({ page }) => {
    const w = watch(page);
    await page.goto('/study?tab=progress');
    await expect(page.getByText('Sign in to see your progress from the questions you answer.')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Flashcards (this device only)' })).toBeVisible();
    expect(w.requested.filter((url) => /\/practice\/progress/.test(url))).toEqual([]);
    expect(await noSideScroll(page)).toBe(true); expect(await axeViolations(page)).toEqual([]);
    expect(w.consoleErrors).toEqual([]); expect(w.thirdParty()).toEqual([]);
  });

  test('a new student sees an honest empty state with no zeros, and no streak number is invented', async ({ page }) => {
    const token = await newStudent(); const w = watch(page);
    await page.addInitScript((t) => localStorage.setItem('affairz_token', t), token);
    await page.goto('/study?tab=progress');
    await expect(page.getByText(/No answers saved yet\./)).toBeVisible();
    await expect(page.getByRole('link', { name: 'Practice', exact: true }).last()).toBeVisible();
    await expect(page.getByText('0-day streak')).toBeVisible();
    await expect(page.getByText('Save an answer to a question to start a streak.')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Your answers (saved to your account)' })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Flashcards (this device only)' })).toBeVisible();
    expect(await noSideScroll(page)).toBe(true); expect(await axeViolations(page)).toEqual([]);
    expect(w.consoleErrors).toEqual([]); expect(w.thirdParty()).toEqual([]);
  });

  test('a student with saved answers sees exactly the figures the server recorded, reached from the keyboard', async ({ page }) => {
    const token = await newStudent();
    const api = await request.newContext({ baseURL: API, extraHTTPHeaders: { Authorization: `Bearer ${token}` } });
    const questions = ((await (await api.get('/api/v1/practice/session?source=CA&count=50')).json()).data.questions as { id: string; subject: string | null; options: { label: string }[] }[]).slice(0, 10);
    test.skip(questions.length < 4, 'The dev database has too few published current-affairs questions.');
    const answer = (q: { id: string }, label: string) => api.post('/api/v1/practice/ca-attempts', { data: { questionId: q.id, label } });
    const rightLabel = async (q: { id: string; options: { label: string }[] }) => (await (await api.post('/api/v1/practice/ca-check', { data: { questionId: q.id, label: q.options[0]!.label } })).json()).data.correctOptionId as string;
    const wrongLabel = async (q: { id: string; options: { label: string }[] }) => { const right = await rightLabel(q); return q.options.find((o) => o.label !== right)!.label; };
    const half = Math.ceil(questions.length / 2);
    for (const [i, q] of questions.entries()) await answer(q, i < half ? await rightLabel(q) : await wrongLabel(q));
    await answer(questions[0]!, await wrongLabel(questions[0]!));   // a retry: saved, but not counted again
    const server = (await (await api.get('/api/v1/practice/progress?tzOffset=0')).json()).data as Progress;
    expect(server.repeats).toBe(1);
    // B6.3: the subject each question was shown under is the subject its answer is counted under.
    const shown = new Map<string, number>(); for (const q of questions) if (q.subject) shown.set(q.subject, (shown.get(q.subject) ?? 0) + 1);
    for (const [subject, count] of shown) expect(server.bySubject.find((row) => row.subject === subject)?.attempted, `answers counted under "${subject}"`).toBe(count);
    const scored = server.totals.correct + server.totals.wrong;

    const w = watch(page);
    await page.addInitScript((t) => localStorage.setItem('affairz_token', t), token);
    await page.goto('/study');
    // Keyboard path (M2): the selected tab is the only Tab stop; End moves focus to the last tab; Enter selects it.
    await page.getByRole('tab', { name: 'Flashcards' }).focus();
    await page.keyboard.press('End'); await expect(page.getByRole('tab', { name: 'My progress' })).toBeFocused();
    await expect(page.getByRole('tab', { name: 'Flashcards' })).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('Enter'); await expect(page.getByRole('tab', { name: 'My progress' })).toHaveAttribute('aria-selected', 'true');
    await expect(page).toHaveURL(/tab=progress/);

    const answers = page.getByRole('heading', { name: 'Your answers (saved to your account)' }).locator('xpath=ancestor::section[1]');
    await expect(answers).toContainText(`${server.totals.attempted + server.repeats} answers saved · ${server.totals.attempted} counted`);
    await expect(answers).toContainText(scored ? `${server.totals.correct} of ${scored} scored answer${scored === 1 ? '' : 's'} right (${Math.round((server.totals.correct * 100) / scored)}%)` : 'No scored answers yet.');
    await expect(answers).toContainText(`${server.totals.skipped} skipped · ${server.totals.unscored} without an answer key`);
    const subjects = page.getByRole('heading', { name: 'Subjects' }).locator('xpath=ancestor::section[1]');
    for (const row of server.bySubject) {
      const rowScored = row.correct + row.wrong;
      await expect(subjects.getByRole('listitem').filter({ hasText: row.subject }).first()).toContainText(rowScored ? `${row.correct} of ${rowScored} scored answer${rowScored === 1 ? '' : 's'} right` : 'No scored answers yet');
    }
    await expect(page.getByRole('heading', { name: 'Consistency' }).locator('xpath=ancestor::section[1]')).toContainText(`Streak ${server.streak.current} ${server.streak.current === 1 ? 'day' : 'days'} (best ${server.streak.best})`);
    await expect(page.getByText(`${server.streak.current}-day streak`)).toBeVisible();
    // Only today has answers, so the last-7-days comparison is honestly not available.
    await expect(page.getByText(/Not enough answers in one of the two weeks to compare/)).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Flashcards (this device only)' })).toBeVisible();
    expect(await page.locator('main, body').first().innerText()).not.toMatch(/improv|declin|worse|better than/i);
    expect(await noSideScroll(page)).toBe(true); expect(await axeViolations(page)).toEqual([]);
    expect(w.consoleErrors).toEqual([]); expect(w.thirdParty()).toEqual([]);
    await api.dispose();
  });
});
