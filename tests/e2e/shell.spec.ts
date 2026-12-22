import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { expect, request, test, type Page } from '@playwright/test';
import { PrismaClient } from '@prisma/client';

/**
 * Real-browser checks of the student and admin shells at phone, tablet, laptop and desktop widths:
 * which navigation shows where, destinations and URLs, no sideways scroll, keyboard behaviour, colour contrast and structure with axe,
 * and that the theme is light by default whatever the device prefers.
 */
const axeSource = createRequire(`${process.cwd()}/apps/web/package.json`).resolve('axe-core/axe.min.js');
const envValue = (name: string) => fs.readFileSync(path.resolve(process.cwd(), '.env'), 'utf8').split(/\r?\n/).find((l) => l.startsWith(`${name}=`))?.slice(name.length + 1).trim().replace(/^["']|["']$/g, '');

async function axeViolations(page: Page) {
  await page.addScriptTag({ path: axeSource });
  return page.evaluate(async () => {
    // @ts-expect-error axe is injected above
    const result = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] } });
    return result.violations.map((v: { id: string; impact: string; nodes: { target: string[] }[] }) => `${v.impact} ${v.id}: ${v.nodes.slice(0, 4).map((n) => n.target.join(' ')).join(' | ')}`);
  });
}
const noSidewaysScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const width = (page: Page) => page.viewportSize()!.width;

const DESTINATIONS: [string, string, string][] = [['Home', '/', 'Home'], ['Current Affairs', '/news', 'News'], ['PYQs', '/pyqs', 'PYQs'], ['Practice', '/practice', 'Practice'], ['Study', '/study', 'Study']];

test.describe('student shell', () => {
  test('shows the bottom tabs on phones and the top menu from tablet width, never both', async ({ page }) => {
    await page.goto('/');
    const phone = width(page) < 768;
    const top = page.locator('header nav[aria-label="Main"]');
    const bottom = page.locator('nav[aria-label="Main"]').last();
    expect(await top.isVisible()).toBe(!phone);
    expect(await bottom.isVisible()).toBe(phone);
    const visible = phone ? bottom : top;
    for (const [label, href, short] of DESTINATIONS) await expect(visible.getByRole('link', { name: phone ? short : label, exact: true })).toHaveAttribute('href', href);
    if (!phone) await expect(top.getByRole('link', { name: 'Patterns', exact: true })).toHaveAttribute('href', '/patterns');
    if (phone) for (const [, , short] of DESTINATIONS) await expect(bottom.getByText(short, { exact: true })).toBeVisible();
  });

  test('every destination opens its page, keeps its URL and marks itself current', async ({ page }) => {
    const phone = width(page) < 768;
    await page.goto('/');
    const nav = () => phone ? page.locator('nav[aria-label="Main"]').last() : page.locator('header nav[aria-label="Main"]');
    for (const [label, href, short] of DESTINATIONS.slice(1)) {
      const name = phone ? short : label; // the phone tabs are named by the text they show
      await nav().getByRole('link', { name, exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`${href}$`));
      await expect(nav().getByRole('link', { name, exact: true })).toHaveAttribute('aria-current', 'page');
      await expect(page.locator('main#content')).toBeVisible();
      expect(await noSidewaysScroll(page)).toBe(true);
    }
  });

  test('the skip link is the first Tab stop and moves focus to the content', async ({ page }) => {
    await page.goto('/pyqs');
    await page.waitForLoadState('networkidle'); // a cold dev server can reload the page once after its first dependency scan; start from a settled page
    await page.keyboard.press('Tab');
    const skip = page.getByRole('link', { name: 'Skip to content' });
    await expect(skip).toBeFocused();
    await expect(skip).toBeVisible();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/#content$/);
  });

  test('the top bar stays in view while the page scrolls', async ({ page }) => {
    await page.goto('/news');
    await page.evaluate(() => window.scrollTo(0, 600));
    const box = await page.locator('header').first().boundingBox();
    expect(box!.y).toBeGreaterThanOrEqual(-1);
    expect(box!.y).toBeLessThanOrEqual(1);
  });

  for (const theme of ['light', 'dark'] as const) {
    test.describe(`${theme} theme`, () => {
      // The device is set to the opposite on purpose: the app follows its own setting only.
      test.use({ colorScheme: theme === 'light' ? 'dark' : 'light' });
      test('applies the chosen theme and has no axe violations', async ({ page }) => {
        if (theme === 'dark') await page.addInitScript(() => localStorage.setItem('affairz_theme', 'dark'));
        for (const url of ['/', '/news', '/pyqs']) {
          await page.goto(url);
          await expect(page.locator('main#content')).toBeVisible();
          if (theme === 'light') await expect(page.locator('html')).not.toHaveAttribute('data-theme', 'dark'); else await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
          expect(await axeViolations(page), url).toEqual([]);
          expect(await noSidewaysScroll(page), url).toBe(true);
        }
      });
    });
  }

  test('makes no request to a third-party host', async ({ page }) => {
    const hosts = new Set<string>();
    page.on('request', (r) => { if (r.url().startsWith('http')) hosts.add(new URL(r.url()).host); });
    await page.goto('/news');
    await page.waitForLoadState('networkidle');
    expect([...hosts].filter((h) => !['127.0.0.1:5173', '127.0.0.1:4000', 'localhost:4000'].includes(h))).toEqual([]);
  });
});

const SECTIONS = ['Overview', 'News CMS', 'PYQ editor', 'Subjects & topics', 'Mapping desk', 'Sources', 'Review queue', 'Evaluation', 'Question drafts', 'Students', 'Content', 'Audit log', 'System'];

test.describe('admin shell', () => {
  let adminToken = '';
  let studentToken = '';
  const studentEmails: string[] = [];
  test.beforeAll(async () => {
    const email = envValue('ADMIN_EMAIL'); const password = envValue('ADMIN_PASSWORD');
    test.skip(!email || !password, 'Root .env does not define seeded admin credentials.');
    const api = await request.newContext({ baseURL: 'http://127.0.0.1:4000' });
    const login = await api.post('/api/v1/auth/login', { data: { email, password } });
    expect(login.ok()).toBeTruthy();
    adminToken = (await login.json()).data.token;
    const stamp = Date.now();
    const studentEmail = `shell.${stamp}@example.org`;
    studentEmails.push(studentEmail);
    const student = await api.post('/api/v1/auth/register', { data: { email: studentEmail, password: `Shell-Check-${stamp}`, name: 'Shell Check' } });
    studentToken = (await student.json()).data.token;
    await api.dispose();
  });
  // Each run registers one throwaway student for the access-denied check. Remove it afterwards so repeated runs leave nothing behind.
  // Only STUDENT accounts with an address this spec generated are touched, and the delete cascades to anything they own.
  test.afterAll(async () => {
    if (studentEmails.length === 0) return;
    const db = new PrismaClient({ datasourceUrl: envValue('DATABASE_URL') });
    try { await db.user.deleteMany({ where: { email: { in: studentEmails }, role: 'STUDENT' } }); } finally { await db.$disconnect(); }
  });
  const asAdmin = async (page: Page) => { await page.addInitScript((t) => localStorage.setItem('affairz_token', t), adminToken); await page.goto('/admin'); await expect(page.getByRole('heading', { name: 'Editorial control room', level: 1 })).toBeVisible(); await expect(page.getByRole('heading', { name: 'Student accounts', exact: true })).toBeVisible(); /* the Overview has loaded, so later checks do not race its first render */ };

  test('sidebar from laptop width, drawer below it', async ({ page }) => {
    await asAdmin(page);
    const wide = width(page) >= 1024;
    const list = page.getByRole('tablist', { name: 'Admin sections' });
    const toggle = page.getByRole('button', { name: 'Sections', exact: true });
    expect(await list.isVisible()).toBe(wide);
    expect(await toggle.isVisible()).toBe(!wide);
    if (wide) {
      const box = await list.boundingBox();
      const main = await page.locator('main#content').boundingBox();
      expect(box!.x).toBeLessThan(main!.x + 40); // beside the content, not above it
      await expect(page.getByRole('tab')).toHaveCount(SECTIONS.length);
    }
    expect(await noSidewaysScroll(page)).toBe(true);
  });

  test('all thirteen sections are reachable, show their panel and breadcrumb, and keep the page URL', async ({ page }) => {
    await asAdmin(page);
    const wide = width(page) >= 1024;
    for (const label of SECTIONS) {
      if (!wide) await page.getByRole('button', { name: 'Sections', exact: true }).click();
      await page.getByRole('tab', { name: label, exact: true }).click();
      await expect(page).toHaveURL(/\/admin(\?section=[a-z]+)?$/);
      await expect(page.getByRole('tab', { name: label, exact: true })).toHaveAttribute('aria-selected', 'true');
      await expect(page.getByRole('navigation', { name: 'Breadcrumb' }).getByText(label, { exact: true })).toHaveAttribute('aria-current', 'page');
      await expect(page.getByRole('tabpanel')).toBeVisible();
      expect(await noSidewaysScroll(page), label).toBe(true);
    }
  });

  test('keyboard: arrows move between sections on a wide screen', async ({ page }) => {
    test.skip(width(page) < 1024, 'The sidebar is a drawer on this width; its keyboard behaviour is covered in the drawer test.');
    await asAdmin(page);
    await page.getByRole('tab', { name: 'Overview' }).focus();
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('tab', { name: 'News CMS' })).toBeFocused();
    await expect(page.getByRole('tab', { name: 'News CMS' })).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('End');
    await expect(page.getByRole('tab', { name: 'System' })).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('tab', { name: 'Overview' })).toBeFocused();
  });

  test('drawer: opens, traps focus, closes with Esc to its button, and closes on choosing a section', async ({ page }) => {
    test.skip(width(page) >= 1024, 'No drawer at laptop width and above.');
    await asAdmin(page);
    const toggle = page.getByRole('button', { name: 'Sections', exact: true });
    await expect(page.getByRole('tablist')).toBeHidden();
    await toggle.click();
    await expect(page.getByRole('tablist', { name: 'Admin sections' })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Overview' })).toBeFocused();
    for (let i = 0; i < 6; i++) { await page.keyboard.press('Tab'); expect(await page.evaluate(() => !!document.activeElement?.closest('[id$="-sections"]')), 'focus stays inside the drawer').toBe(true); }
    await page.keyboard.press('Escape');
    await expect(page.getByRole('tablist')).toBeHidden();
    await expect(toggle).toBeFocused();
    await toggle.click();
    await page.getByRole('tab', { name: 'Sources', exact: true }).click();
    await expect(page.getByRole('tablist')).toBeHidden();
    await expect(toggle).toBeFocused();
    await expect(page.getByRole('navigation', { name: 'Breadcrumb' }).getByText('Sources', { exact: true })).toBeVisible();
    await toggle.click();
    await page.mouse.click(width(page) - 40, 300); // the scrim (clear of the scrollbar)
    await expect(page.getByRole('tablist')).toBeHidden();
  });

  test('drawer: the whole page behind it is inert and hidden from assistive technology, and comes back exactly on close', async ({ page }) => {
    test.skip(width(page) >= 1024, 'No drawer at laptop width and above.');
    await asAdmin(page);
    const behind = ['a[href="#content"]', 'header:has(a[href="/"])', 'main#content > *', 'nav[aria-label="Main"]:not(header nav)'];
    const state = () => page.evaluate((selectors) => selectors.map((sel) => [...document.querySelectorAll(sel)].map((el) => [!!el.closest('[inert]'), !!el.closest('[aria-hidden="true"]')])), behind);
    const toggle = page.getByRole('button', { name: 'Sections', exact: true });
    const marks = () => page.evaluate(() => [...document.querySelectorAll('[inert], [aria-hidden="true"]')].map((el) => el.tagName + '.' + String(el.getAttribute('class')).slice(0, 30)));
    const before = await marks(); // decorative icons and the like were already hidden
    expect((await state()).flat().every(([i, h]) => !i && !h)).toBe(true);
    await toggle.click();
    const open = await state();
    // Skip link, student header, the admin page heading and panel, and the bottom tabs: all dead while the drawer is open.
    for (const [index, entries] of open.entries()) {
      const live = entries.filter(([i, h]) => !i || !h);
      // main#content's children include the drawer wrapper itself, which has to stay live; everything else must not.
      if (index === 2) expect(live.length).toBeLessThanOrEqual(1); else expect(live, behind[index]).toEqual([]);
    }
    // The accessibility tree holds the drawer and nothing else: no page heading, no header or bottom links.
    await expect(page.getByRole('heading', { name: 'Editorial control room' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Skip to content' })).toHaveCount(0);
    await expect(page.locator('header').getByRole('link')).toHaveCount(0);
    await expect(page.getByRole('tab')).toHaveCount(SECTIONS.length);
    // A pointer cannot reach the header either: the click lands on the scrim, which closes the drawer instead of following the link.
    await page.mouse.click(width(page) - 40, 30);
    await expect(page).toHaveURL(/\/admin(\?section=[a-z]+)?$/);
    await expect(page.getByRole('tablist')).toBeHidden();
    await expect(toggle).toBeFocused();
    // Restored exactly: nothing is left inert or hidden.
    expect(await marks()).toEqual(before);
    await expect(page.getByRole('heading', { name: 'Editorial control room' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Skip to content' })).toHaveCount(1);
    // Tab from inside the open drawer never reaches the header, the bottom tabs or the page.
    await toggle.click();
    const outside: string[] = [];
    for (let i = 0; i < 14; i++) { await page.keyboard.press('Tab'); outside.push(await page.evaluate(() => (document.activeElement?.closest('[id$="-sections"]') ? 'drawer' : `outside:${document.activeElement?.tagName}`))); }
    expect(outside.filter((x) => x !== 'drawer')).toEqual([]);
    for (let i = 0; i < 14; i++) { await page.keyboard.press('Shift+Tab'); outside.push(await page.evaluate(() => (document.activeElement?.closest('[id$="-sections"]') ? 'drawer' : `outside:${document.activeElement?.tagName}`))); }
    expect(outside.filter((x) => x !== 'drawer')).toEqual([]);
    await page.keyboard.press('Escape');
    await expect(toggle).toBeFocused();
  });

  for (const theme of ['light', 'dark'] as const) {
    test(`has no axe violations in the ${theme} theme, drawer open and closed`, async ({ page }) => {
      if (theme === 'dark') await page.addInitScript(() => localStorage.setItem('affairz_theme', 'dark'));
      await asAdmin(page);
      expect(await axeViolations(page)).toEqual([]);
      if (width(page) < 1024) {
        await page.getByRole('button', { name: 'Sections', exact: true }).click();
        expect(await axeViolations(page)).toEqual([]);
      }
    });
  }

  test('a student is still refused, and the shell is never built for them', async ({ page }) => {
    await page.addInitScript((t) => localStorage.setItem('affairz_token', t), studentToken);
    await page.goto('/admin');
    await expect(page.getByRole('heading', { name: 'Editors only' })).toBeVisible();
    await expect(page.getByRole('tablist')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Sections', exact: true })).toHaveCount(0);
  });

  test('a visitor is sent to sign in', async ({ page }) => {
    await page.goto('/admin');
    await expect(page.getByRole('heading', { name: 'Sign in to continue' })).toBeVisible();
    await expect(page.getByRole('tablist')).toHaveCount(0);
  });
});
