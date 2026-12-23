import { createRequire } from 'node:module';
import { expect, test, type Page } from '@playwright/test';
import { openMockedAdmin } from './fixtures/adminMock';

/**
 * C6: the Phase C admin screens (Overview, Students with a selected account, Audit log, System) checked at 360 px and 1280 px, at 200% zoom
 * (a 640 px window, which is what 1280 px becomes at 200%), with WCAG text spacing, with reduced motion, and by keyboard alone.
 * Synthetic API answers; nothing touches a database. Manual screen-reader checks are not part of this file.
 */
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

const SCREENS = [
  { name: 'Overview', path: '/admin?section=overview', ready: (page: Page) => expect(page.getByRole('heading', { name: 'Overview', exact: true })).toBeVisible() },
  { name: 'Students', path: '/admin?section=students', ready: async (page: Page) => { await page.getByRole('button', { name: /Synthetic student 0/ }).first().click(); await expect(page.getByRole('button', { name: 'Disable this account' })).toBeVisible(); } },
  { name: 'Content', path: '/admin?section=content', ready: async (page: Page) => { await expect(page.getByRole('table', { name: /Published questions and articles by subject/ })).toBeVisible(); await expect(page.getByRole('table', { name: /Most missed/ })).toBeVisible(); } },
  { name: 'Content, worth checking', path: '/admin?section=content&view=worth-checking', ready: (page: Page) => expect(page.getByRole('table', { name: /Worth checking/ })).toBeVisible() },
  { name: 'Content, never answered', path: '/admin?section=content&view=never', ready: (page: Page) => expect(page.getByRole('table', { name: 'Questions no student has answered' })).toBeVisible() },
  { name: 'Audit log', path: '/admin?section=audit', ready: (page: Page) => expect(page.getByRole('table', { name: 'Recorded admin actions' })).toBeVisible() },
  { name: 'System', path: '/admin?section=system', ready: (page: Page) => expect(page.getByRole('list', { name: 'System status' })).toBeVisible() },
];

/** WCAG 1.4.12 text spacing, applied on top of the page. */
const TEXT_SPACING = '*{line-height:1.5 !important;letter-spacing:0.12em !important;word-spacing:0.16em !important} p{margin-bottom:2em !important}';

for (const screen of SCREENS) {
  test.describe(screen.name, () => {
    test('fits the window and passes axe in light and dark', async ({ page }) => {
      for (const theme of ['light', 'dark']) {
        await page.unrouteAll();
        await page.addInitScript((value) => localStorage.setItem('affairz_theme', value), theme);
        await openMockedAdmin(page, () => undefined, screen.path);
        await screen.ready(page);
        expect(await fits(page), `${screen.name} ${theme} sideways scroll`).toBe(true);
        expect(await axeViolations(page), `${screen.name} ${theme} axe`).toEqual([]);
      }
    });

    test('survives WCAG text spacing: no sideways scroll, no text cut off', async ({ page }) => {
      await openMockedAdmin(page, () => undefined, screen.path);
      await screen.ready(page);
      await page.addStyleTag({ content: TEXT_SPACING });
      expect(await fits(page), `${screen.name} sideways scroll with text spacing`).toBe(true);
      const clipped = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('body *')].filter((el) => {
        const style = getComputedStyle(el);
        // Visually-hidden helpers (.sr-only) are clipped on purpose.
        const hides = ['hidden', 'clip'].includes(style.overflowY) && style.display !== 'inline' && !el.classList.contains('sr-only');
        return hides && el.clientHeight > 0 && el.scrollHeight > el.clientHeight + 1 && (el.textContent ?? '').trim().length > 0;
      }).slice(0, 5).map((el) => `${el.tagName.toLowerCase()}.${String(el.className).slice(0, 60)}`));
      expect(clipped, `${screen.name} clipped text`).toEqual([]);
      expect(await axeViolations(page), `${screen.name} axe with text spacing`).toEqual([]);
    });

    test('with reduced motion, nothing keeps animating', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await openMockedAdmin(page, () => undefined, screen.path);
      await screen.ready(page);
      await page.waitForTimeout(500);
      const running = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running' && (a.effect?.getComputedTiming().iterations ?? 1) === Infinity).length);
      expect(running, `${screen.name} infinite animations`).toBe(0);
    });

    test('works by keyboard: Tab moves on, every stop shows where focus is, and there is no trap', async ({ page }) => {
      await openMockedAdmin(page, () => undefined, screen.path);
      await screen.ready(page);
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
      const seen = new Set<string>(); const invisible: string[] = [];
      for (let i = 0; i < 45; i++) {
        await page.keyboard.press('Tab');
        const stop = await page.evaluate(() => {
          const el = document.activeElement as HTMLElement | null;
          if (!el || el === document.body) return null;
          const style = getComputedStyle(el); const box = el.getBoundingClientRect();
          // A date field has several native stops (month, day, year, picker button) that the browser highlights itself; our outline covers the first three.
          const indicated = (style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0) || style.boxShadow !== 'none' || (el as HTMLInputElement).type === 'date';
          return { id: `${el.tagName}:${el.getAttribute('aria-label') ?? el.textContent?.trim().slice(0, 30) ?? ''}:${Math.round(box.top)}:${Math.round(box.left)}`, indicated, visible: box.width > 0 && box.height > 0 };
        });
        if (!stop) continue;
        seen.add(stop.id);
        if (!stop.indicated || !stop.visible) invisible.push(stop.id);
      }
      expect(seen.size, `${screen.name} focus stops`).toBeGreaterThan(5);
      expect(invisible, `${screen.name} stops with no visible focus`).toEqual([]);
    });
  });
}
