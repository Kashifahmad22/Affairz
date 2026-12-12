import { expect, test } from '@playwright/test';

test.describe('Affairz responsive smoke journey', () => {
  test('renders the dashboard and primary navigation without horizontal overflow', async ({ page }, testInfo) => {
    const errors: string[] = [];
    page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
    await page.goto('/');
    await expect(page.getByText('Build the context behind every question.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Current Affairs' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: `test-results/${testInfo.project.name}-dashboard.png`, fullPage: true });
    expect(errors).toEqual([]);
  });

  test('navigates through student reading and practice screens', async ({ page }) => {
    await page.goto('/news');
    await expect(page.getByRole('heading', { name: 'Current affairs' })).toBeVisible();
    await page.getByRole('link', { name: 'PYQs' }).click();
    await expect(page.getByRole('heading', { name: 'Previous Year Questions' })).toBeVisible();
    await page.getByRole('link', { name: 'Practice' }).click();
    await expect(page.getByText('Verified practice questions will appear here.', { exact: true }).or(page.getByText(/Practice \/ 20/))).toBeVisible();
  });
});
