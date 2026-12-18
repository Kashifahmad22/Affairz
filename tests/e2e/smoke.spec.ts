import { expect, test } from '@playwright/test';

test.describe('Affairz responsive smoke journey', () => {
  test('renders the dashboard and primary navigation without horizontal overflow', async ({ page }, testInfo) => {
    const errors: string[] = [];
    page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
    await page.goto('/');
    await expect(page.getByText('Build the context behind every question.')).toBeVisible();
    await expect(page.locator('nav[aria-label="Main"]:visible').getByRole('link', { name: 'Current Affairs', exact: true })).toBeVisible();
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
    await expect(page.getByRole('heading', { name: 'Set up your practice' })).toBeVisible();
  });

  test('switches between English and Hindi, keeps <html lang> in sync and remembers the choice', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    const group = page.getByRole('group', { name: 'Language / भाषा' });
    await group.getByRole('button', { name: 'Hindi' }).click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'hi');
    await expect(group.getByRole('button', { name: 'Hindi' })).toHaveAttribute('aria-pressed', 'true');
    await page.goto('/news');
    await expect(page.locator('html')).toHaveAttribute('lang', 'hi');
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('lang', 'hi');
    await group.getByRole('button', { name: 'English' }).click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  });
});
