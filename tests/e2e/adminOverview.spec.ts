import { createRequire } from 'node:module';
import { expect, test, type Page } from '@playwright/test';
import { FAIL, openMockedAdmin, syntheticOverview } from './fixtures/adminMock';

/** C1: the admin Overview and section deep links in a real browser, with synthetic API answers (no database, no real data). */
const axeSource = createRequire(`${process.cwd()}/apps/web/package.json`).resolve('axe-core/axe.min.js');
async function axeViolations(page: Page) {
  await page.addScriptTag({ path: axeSource });
  return page.evaluate(async () => {
    // @ts-expect-error axe is injected above
    const result = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] } });
    return result.violations.map((v: { id: string; impact: string; nodes: { target: string[] }[] }) => `${v.impact} ${v.id}: ${v.nodes.slice(0, 4).map((n) => n.target.join(' ')).join(' | ')}`);
  });
}
const overviewFor = (url: string) => (url.includes('/admin/insights/overview') ? syntheticOverview(Number(new URL(url).searchParams.get('window'))) : undefined);
const wide = (page: Page) => page.viewportSize()!.width >= 1024;
const openSection = async (page: Page, name: string) => { if (!wide(page)) await page.getByRole('button', { name: 'Sections', exact: true }).click(); await page.getByRole('tab', { name, exact: true }).click(); };
const shots = process.env.C1_SHOTS;

for (const theme of ['light', 'dark'] as const) {
  test(`Overview shows every tile, fits the screen and has no axe violations (${theme})`, async ({ page }) => {
    if (theme === 'dark') await page.addInitScript(() => localStorage.setItem('affairz_theme', 'dark'));
    await openMockedAdmin(page, overviewFor);
    await expect(page.getByRole('heading', { name: 'Student accounts', exact: true })).toBeVisible();
    for (const name of ['Students who answered', 'Answers saved', 'Articles', 'Previous-year questions', 'Waiting for review', 'Last import', 'Daily editions', 'Not collected yet']) await expect(page.getByRole('region', { name, exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    expect(await axeViolations(page)).toEqual([]);
    if (shots) await page.screenshot({ path: `${shots}/overview-${theme}-${page.viewportSize()!.width}.png`, fullPage: true });
  });
}

test('the period control asks for 7 and 90 days, and the tables hold that many days', async ({ page }) => {
  const asked: string[] = [];
  page.on('request', (r) => { if (r.url().includes('/admin/insights/overview')) asked.push(new URL(r.url()).searchParams.get('window')!); });
  await openMockedAdmin(page, overviewFor);
  await expect(page.getByRole('heading', { name: 'Student accounts', exact: true })).toBeVisible();
  await page.locator('fieldset').getByText('Last 7 days', { exact: true }).click();
  await expect(page.getByText('Created in the last 7 days')).toBeVisible();
  await page.locator('fieldset').getByText('Last 90 days', { exact: true }).click();
  await expect(page.getByText('Created in the last 90 days')).toBeVisible();
  expect(asked).toEqual(['30', '7', '90']);
  await page.getByText('Show as table').first().click();
  await expect(page.getByRole('region', { name: 'New student accounts per day, table' }).getByRole('row')).toHaveCount(91);
});

test('a section can be opened by link, kept on reload, and an unknown one falls back to Overview', async ({ page }) => {
  await openMockedAdmin(page, overviewFor, '/admin?section=pyq');
  await expect(page.getByRole('heading', { name: 'Create PYQ' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Create PYQ' })).toBeVisible();
  await expect(page).toHaveURL(/\/admin\?section=pyq$/);
  await openSection(page, 'Sources');
  await expect(page).toHaveURL(/\/admin\?section=sources$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/admin\?section=pyq$/);
  await page.goto('/admin?section=not-a-section');
  await expect(page.getByRole('heading', { name: 'Student accounts', exact: true })).toBeVisible();
  await page.goto('/admin');
  await expect(page.getByRole('heading', { name: 'Student accounts', exact: true })).toBeVisible();
});

test('a failed overview shows an error and a retry, not numbers', async ({ page }) => {
  await openMockedAdmin(page, (url) => (url.includes('/admin/insights/overview') ? FAIL : undefined));
  await expect(page.getByText('Could not load the overview')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Student accounts', exact: true })).toHaveCount(0); // no Overview tile appears; the separate Learning section has its own figures
});
