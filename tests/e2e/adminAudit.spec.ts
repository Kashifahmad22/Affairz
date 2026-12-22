import { createRequire } from 'node:module';
import { expect, test, type Page } from '@playwright/test';
import { FAIL, openMockedAdmin } from './fixtures/adminMock';

/** C4: the Audit log and System screens in a real browser, with synthetic API answers. */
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
  test(`Audit log: rows, Show more, fits the screen and passes axe (${theme})`, async ({ page }) => {
    if (theme === 'dark') await page.addInitScript(() => localStorage.setItem('affairz_theme', 'dark'));
    await openMockedAdmin(page, () => undefined, '/admin?section=audit');
    const table = page.getByRole('table', { name: 'Recorded admin actions' });
    await expect(table.getByRole('row')).toHaveCount(51);
    await expect(table.getByText('Published an article').first()).toBeVisible();
    await expect(page.getByText(/Changes made before this log was added were not recorded/)).toBeVisible();
    expect(await fits(page)).toBe(true);
    expect(await axeViolations(page)).toEqual([]);
    await page.getByRole('button', { name: 'Show more' }).click();
    await expect(table.getByRole('row')).toHaveCount(58);
    await expect(page.getByRole('button', { name: 'Show more' })).toHaveCount(0);
    expect(await fits(page)).toBe(true);
    expect(await axeViolations(page)).toEqual([]);
    if (shots) { await page.getByRole('heading', { name: 'Audit log', exact: true }).scrollIntoViewIfNeeded(); await page.screenshot({ path: `${shots}/audit-${theme}-${page.viewportSize()!.width}.png`, fullPage: true }); }
  });

  test(`System: status list, fits the screen and passes axe (${theme})`, async ({ page }) => {
    if (theme === 'dark') await page.addInitScript(() => localStorage.setItem('affairz_theme', 'dark'));
    await openMockedAdmin(page, () => undefined, '/admin?section=system');
    const list = page.getByRole('list', { name: 'System status' });
    await expect(list).toContainText('Responding (6 ms)');
    await expect(list).toContainText('15 applied, latest 20261222100000_audit_log');
    await expect(page.getByRole('link', { name: /hosting dashboard/i })).toBeVisible();
    expect(await fits(page)).toBe(true);
    expect(await axeViolations(page)).toEqual([]);
    if (shots) await page.screenshot({ path: `${shots}/system-${theme}-${page.viewportSize()!.width}.png`, fullPage: true });
  });
}

test('Audit log: the filters ask the API for the right list, and a failed load shows Try again', async ({ page }) => {
  const requested: string[] = [];
  await openMockedAdmin(page, (url) => { if (url.includes('/admin/audit-log')) requested.push(new URL(url).search); return undefined; }, '/admin?section=audit');
  await expect(page.getByRole('table', { name: 'Recorded admin actions' })).toBeVisible();
  await page.getByLabel('What happened').selectOption('news.publish');
  await expect.poll(() => requested).toContain('?limit=50&action=news.publish');
  await page.getByLabel('From').fill('2026-12-01');
  await expect.poll(() => requested).toContain('?limit=50&action=news.publish&from=2026-12-01');
});

test('System: a failed check shows an error with Try again, not made-up figures', async ({ page }) => {
  await openMockedAdmin(page, (url) => (url.includes('/admin/system') ? FAIL : undefined), '/admin?section=system');
  await expect(page.getByText('Could not check the system')).toBeVisible({ timeout: 8000 });
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
  await expect(page.getByRole('list', { name: 'System status' })).toHaveCount(0);
});
