import { expect, test, type Page } from '@playwright/test';
import { openMockedAdmin, syntheticPyqs } from './fixtures/adminMock';

/** C1: the Create PYQ form must keep its own height whatever the length of the PYQ list beside or below it. */
async function formHeight(page: Page, count: number) {
  await openMockedAdmin(page, (url) => (url.includes('/admin/pyqs') ? syntheticPyqs(count) : undefined));
  await expect(page.getByRole('heading', { name: 'Editorial control room', level: 1 })).toBeVisible();
  const wide = page.viewportSize()!.width >= 1024;
  if (!wide) await page.getByRole('button', { name: 'Sections', exact: true }).click();
  await page.getByRole('tab', { name: 'PYQ editor' }).click();
  if (count > 0) await expect(page.getByText('Synthetic layout question number 0.').first()).toBeVisible();
  const form = page.locator('form', { has: page.getByRole('heading', { name: 'Create PYQ' }) });
  await expect(form).toBeVisible();
  return Math.round((await form.boundingBox())!.height);
}

test.describe('Create PYQ form height', () => {
  test('does not grow with the number of PYQs (0, 50 and 200)', async ({ page }) => {
    const heights: Record<number, number> = {};
    for (const count of [0, 50, 200]) { await page.unrouteAll(); heights[count] = await formHeight(page, count); }
    if (process.env.C1_SHOTS) { await page.unrouteAll(); await formHeight(page, 50); await page.screenshot({ path: `${process.env.C1_SHOTS}/pyq-form-50-${page.viewportSize()!.width}.png` }); }
    console.log(`MEASURE width=${page.viewportSize()!.width} form height by list size: ${JSON.stringify(heights)}`);
    expect(heights[50] - heights[0]).toBeLessThanOrEqual(24);
    expect(heights[200] - heights[0]).toBeLessThanOrEqual(24);
  });

  test('has no sideways scroll with 200 PYQs', async ({ page }) => {
    await formHeight(page, 200);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
});
