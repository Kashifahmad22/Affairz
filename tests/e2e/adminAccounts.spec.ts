import { createRequire } from 'node:module';
import { expect, test, type Page } from '@playwright/test';
import { openMockedAdmin } from './fixtures/adminMock';

/** C5: disabling and re-enabling an account from the Students screen, in a real browser, with synthetic API answers. */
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
  test(`Account access: confirm, disable, see the state, re-enable; fits the screen and passes axe (${theme})`, async ({ page }) => {
    if (theme === 'dark') await page.addInitScript(() => localStorage.setItem('affairz_theme', 'dark'));
    let disabledAt: string | null = null;
    const posts: { url: string; body: string }[] = [];
    await openMockedAdmin(page, (url) => {
      if (/\/admin\/users\/[^/]+\/(disable|enable)$/.test(url)) {
        posts.push({ url, body: '' });
        disabledAt = url.endsWith('/disable') ? '2026-12-22T10:00:00.000Z' : null;
        return { id: 'x', disabledAt };
      }
      if (/\/admin\/users\/[^/]+\/summary/.test(url)) return { user: { id: 'x', name: 'Synthetic student 0', email: 'synthetic@example.test', role: 'STUDENT', createdAt: '2026-12-01T05:00:00.000Z', disabledAt }, answers: { pyq: 25, currentAffairs: 10 }, bookmarks: { pyq: 3, articles: 2 }, lastAnsweredAt: '2026-12-20T05:00:00.000Z', progress: { totals: { attempted: 30, correct: 20, wrong: 8, skipped: 2, unscored: 0, points: 12.5, accuracy: 71 }, repeats: 5, pyq: { attempted: 30, correct: 20, wrong: 8, skipped: 2, unscored: 0, points: 12.5, accuracy: 71 }, practice: { attempted: 0, correct: 0, wrong: 0, skipped: 0, unscored: 0, points: 0, accuracy: 0 }, streak: { current: 2, best: 6, studiedToday: false }, today: '2026-12-22', bySubject: [] }, truncated: false };
      return undefined;
    }, '/admin?section=students');
    await page.getByRole('button', { name: /Synthetic student 0/ }).first().click();
    const disable = page.getByRole('button', { name: 'Disable this account' });
    await expect(disable).toBeVisible();
    await disable.click();
    await expect(page.getByText('Disable Synthetic student 0?')).toBeVisible();
    await page.getByLabel('Reason (optional)').selectOption('SPAM');
    expect(await fits(page)).toBe(true);
    expect(await axeViolations(page)).toEqual([]);
    if (shots) await page.screenshot({ path: `${shots}/accounts-confirm-${theme}-${page.viewportSize()!.width}.png`, fullPage: true });
    await page.getByRole('button', { name: 'Disable', exact: true }).click();
    await expect(page.getByText('Synthetic student 0 is disabled.')).toBeVisible();
    await expect(page.getByText(/This account cannot sign in/)).toBeVisible();
    expect(posts).toHaveLength(1);
    // The pointer is still over where the confirm button was; let its hover colour transition finish before measuring contrast.
    await page.mouse.move(0, 0); await page.waitForTimeout(400);
    expect(await fits(page)).toBe(true);
    expect(await axeViolations(page)).toEqual([]);
    if (shots) await page.screenshot({ path: `${shots}/accounts-disabled-${theme}-${page.viewportSize()!.width}.png`, fullPage: true });
    await page.getByRole('button', { name: 'Re-enable this account' }).click();
    await page.getByRole('button', { name: 'Re-enable', exact: true }).click();
    await expect(page.getByText('Synthetic student 0 can sign in again.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Disable this account' })).toBeVisible();
    expect(posts).toHaveLength(2);
  });
}
