import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { expect, request, test, type Page } from '@playwright/test';

/**
 * Login tabs (B6.2): the Account tablist works from the keyboard alone (Left/Right/Home/End move focus, Enter or Space selects), both
 * tabs are tied to one tabpanel, and a keyboard-only student can sign in and create an account. Also axe in both modes, no sideways
 * scroll, no console errors and no third-party requests.  Account creation is answered by a stub so the run adds nothing to the database and stays inside the sign-up rate limit; sign-in uses the seeded admin.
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
  return { consoleErrors, thirdParty: () => requested.filter((url) => !/^http:\/\/(127\.0\.0\.1|localhost):\d+\//.test(url) && !url.startsWith('data:') && !url.startsWith('blob:')) };
};
const activeTab = (page: Page) => page.evaluate(() => document.activeElement?.getAttribute('role') === 'tab' ? document.activeElement.textContent : null);

test.describe('login tabs', () => {
  test('the tabs follow the keyboard pattern, are tied to one panel, and pass axe in both modes', async ({ page }) => {
    const w = watch(page);
    await page.goto('/login');
    const signIn = page.getByRole('tab', { name: 'Sign in' }); const create = page.getByRole('tab', { name: 'Create account' });
    await expect(signIn).toHaveAttribute('aria-selected', 'true');
    await expect(signIn).toHaveAttribute('tabindex', '0'); await expect(create).toHaveAttribute('tabindex', '-1');
    const panel = page.getByRole('tabpanel'); await expect(panel).toHaveCount(1);
    await expect(panel).toHaveAttribute('aria-labelledby', (await signIn.getAttribute('id'))!);
    for (const tab of [signIn, create]) await expect(tab).toHaveAttribute('aria-controls', (await panel.getAttribute('id'))!);
    expect(await axeViolations(page)).toEqual([]); expect(await noSideScroll(page)).toBe(true);

    await signIn.focus();
    await page.keyboard.press('ArrowRight'); expect(await activeTab(page)).toBe('Create account');
    await expect(signIn).toHaveAttribute('aria-selected', 'true'); expect(new URL(page.url()).pathname).toBe('/login');
    await page.keyboard.press('ArrowRight'); expect(await activeTab(page)).toBe('Sign in');
    await page.keyboard.press('End'); expect(await activeTab(page)).toBe('Create account');
    await page.keyboard.press('Home'); expect(await activeTab(page)).toBe('Sign in');
    await page.keyboard.press('ArrowLeft'); expect(await activeTab(page)).toBe('Create account');
    await page.keyboard.press('Enter');
    await expect(create).toHaveAttribute('aria-selected', 'true'); await expect(page.getByLabel('Your name')).toBeVisible();
    await expect(panel).toHaveAttribute('aria-labelledby', (await create.getAttribute('id'))!);
    expect(await axeViolations(page)).toEqual([]); expect(await noSideScroll(page)).toBe(true);
    await page.keyboard.press('Home'); await page.keyboard.press('Space');
    await expect(signIn).toHaveAttribute('aria-selected', 'true'); await expect(page.getByLabel('Your name')).toHaveCount(0);

    await signIn.focus(); await page.keyboard.press('Tab');
    expect(await page.evaluate(() => document.activeElement?.tagName)).toBe('INPUT');
    expect(w.consoleErrors).toEqual([]); expect(w.thirdParty()).toEqual([]);
  });

  test('a keyboard-only visitor can reach Create account and submit it, and can sign in', async ({ page }) => {
    const adminEmail = envValue('ADMIN_EMAIL'); const adminPassword = envValue('ADMIN_PASSWORD');
    test.skip(!adminEmail || !adminPassword, 'Root .env does not define seeded admin credentials.');
    let sent: unknown;
    await page.route('**/api/v1/auth/register', async (route) => { sent = route.request().postDataJSON(); await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ success: true, data: { token: 'stub-token', user: { role: 'STUDENT', name: 'Login Check' } } }) }); });
    await page.goto('/login');
    await page.getByRole('tab', { name: 'Sign in' }).focus(); await page.keyboard.press('End'); await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Create your account');
    await page.keyboard.press('Tab'); await page.keyboard.type('Login Check'); await page.keyboard.press('Tab'); await page.keyboard.type('login.check@example.org'); await page.keyboard.press('Tab'); await page.keyboard.type('Login-Check-123');
    await page.keyboard.press('Enter');
    await page.waitForURL((url) => url.pathname === '/');
    expect(sent).toEqual({ name: 'Login Check', email: 'login.check@example.org', password: 'Login-Check-123' });
    await page.evaluate(() => localStorage.removeItem('affairz_token'));

    await page.goto('/login');
    await page.getByRole('tab', { name: 'Create account' }).focus(); await page.keyboard.press('Home'); await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Welcome back');
    await page.getByLabel('Email').fill(adminEmail!); await page.getByLabel('Password').first().fill(adminPassword!); await page.keyboard.press('Enter');
    await page.waitForURL((url) => url.pathname === '/admin'); await page.waitForFunction(() => Boolean(localStorage.getItem('affairz_token')));
    await page.evaluate(() => localStorage.removeItem('affairz_token'));
  });

  test('/signup opens on Create account with that tab as the Tab stop', async ({ page }) => {
    await page.goto('/signup');
    await expect(page.getByRole('tab', { name: 'Create account' })).toHaveAttribute('tabindex', '0'); await expect(page.getByRole('tab', { name: 'Sign in' })).toHaveAttribute('tabindex', '-1');
    await expect(page.getByRole('tabpanel')).toHaveAttribute('aria-labelledby', (await page.getByRole('tab', { name: 'Create account' }).getAttribute('id'))!);
  });
});
