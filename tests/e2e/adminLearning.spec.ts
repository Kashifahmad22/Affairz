import { createRequire } from 'node:module';
import { expect, test, type Page } from '@playwright/test';
import { FAIL, openMockedAdmin } from './fixtures/adminMock';

/** C2: learning activity on the Overview and the paged account list with a summary, in a real browser with synthetic API answers. */
const axeSource = createRequire(`${process.cwd()}/apps/web/package.json`).resolve('axe-core/axe.min.js');
async function axeViolations(page: Page) {
  await page.addScriptTag({ path: axeSource });
  return page.evaluate(async () => {
    // @ts-expect-error axe is injected above
    const result = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] } });
    return result.violations.map((v: { id: string; impact: string; nodes: { target: string[] }[] }) => `${v.impact} ${v.id}: ${v.nodes.slice(0, 4).map((n) => n.target.join(' ')).join(' | ')}`);
  });
}
const fits = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const shots = process.env.C1_SHOTS;

for (const theme of ['light', 'dark'] as const) {
  test(`Learning activity shows figures, withholds small groups, fits the screen and passes axe (${theme})`, async ({ page }) => {
    if (theme === 'dark') await page.addInitScript(() => localStorage.setItem('affairz_theme', 'dark'));
    await openMockedAdmin(page);
    await expect(page.getByRole('heading', { name: 'Learning activity', exact: true })).toBeVisible();
    const subjects = page.getByRole('table', { name: /Accuracy by subject/ });
    await expect(subjects.getByRole('row', { name: /Synthetic subject A/ })).toContainText('70%');
    await expect(subjects.getByRole('row', { name: /Synthetic subject B/ })).toContainText('not shown');
    await expect(subjects.getByRole('row', { name: /Synthetic subject B/ })).not.toContainText('%');
    await expect(page.getByText('Fewer than 5, not shown')).toHaveCount(2);
    await expect(page.getByRole('table', { name: /Sign-up weeks/ }).getByText('Too early')).toHaveCount(2);
    expect(await fits(page)).toBe(true);
    expect(await axeViolations(page)).toEqual([]);
    if (shots) { await page.getByRole('heading', { name: 'Learning activity', exact: true }).scrollIntoViewIfNeeded(); await page.screenshot({ path: `${shots}/learning-${theme}-${page.viewportSize()!.width}.png`, fullPage: true }); }
  });
}

test('the period control also changes the learning request', async ({ page }) => {
  const requested: string[] = [];
  await openMockedAdmin(page, (url) => { if (url.includes('/insights/learning')) requested.push(new URL(url).searchParams.get('window') ?? ''); return undefined; });
  await expect(page.getByRole('heading', { name: 'Learning activity', exact: true })).toBeVisible();
  await page.locator('fieldset').getByText('Last 90 days').click();
  await expect.poll(() => requested).toContain('90');
  expect(requested[0]).toBe('30');
});

test('a failed learning request shows an error and a retry, not made-up numbers', async ({ page }) => {
  await openMockedAdmin(page, (url) => (url.includes('/insights/learning') ? FAIL : undefined));
  await expect(page.getByText('Could not load the learning figures')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
  await expect(page.getByRole('table', { name: /Accuracy by subject/ })).toHaveCount(0);
});

for (const theme of ['light', 'dark'] as const) {
  test(`Students: masked list, Show more, summary, fits the screen and passes axe (${theme})`, async ({ page }) => {
    if (theme === 'dark') await page.addInitScript(() => localStorage.setItem('affairz_theme', 'dark'));
    await openMockedAdmin(page, () => undefined, '/admin?section=students');
    const list = page.getByRole('list', { name: 'Accounts' });
    await expect(list.getByRole('listitem')).toHaveCount(50);
    await expect(page.getByText('Showing 50 of 57 accounts')).toBeVisible();
    await expect(list.getByText('s***@example.test').first()).toBeVisible();
    await page.getByRole('button', { name: 'Show more' }).click();
    await expect(list.getByRole('listitem')).toHaveCount(57);
    await expect(page.getByRole('button', { name: 'Show more' })).toHaveCount(0);
    await list.getByRole('button', { name: /^Synthetic student 3 / }).click();
    const summary = page.getByRole('region', { name: 'Summary' });
    await expect(summary).toBeVisible();
    await expect(summary.getByText('2 / 6')).toBeVisible();
    expect(await fits(page)).toBe(true);
    expect(await axeViolations(page)).toEqual([]);
    if (shots) await page.screenshot({ path: `${shots}/students-${theme}-${page.viewportSize()!.width}.png`, fullPage: true });
  });
}

test('Students: filters ask the API for the right list, and a search waits for 3 characters', async ({ page }) => {
  const requested: string[] = [];
  await openMockedAdmin(page, (url) => { if (/\/admin\/users(\?|$)/.test(url)) requested.push(new URL(url).search); return undefined; }, '/admin?section=students');
  await expect(page.getByRole('list', { name: 'Accounts' }).getByRole('listitem')).toHaveCount(50);
  await expect(page.getByText('E-mail addresses are masked here')).toBeVisible();
  await page.getByLabel('Show').selectOption('STUDENT');
  await expect.poll(() => requested).toContain('?role=STUDENT');
  await page.getByRole('checkbox', { name: /Never answered a question/ }).check();
  await expect.poll(() => requested).toContain('?role=STUDENT&neverAnswered=true');
  const before = requested.length;
  await page.getByRole('searchbox').fill('ab');
  await expect(page.getByText('Type at least 3 characters to search.')).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await page.waitForTimeout(400);
  expect(requested.length).toBe(before); // nothing was asked for 2 characters
  await page.getByRole('searchbox').fill('abc');
  await expect.poll(() => requested).toContain('?q=abc&role=STUDENT&neverAnswered=true');
});
