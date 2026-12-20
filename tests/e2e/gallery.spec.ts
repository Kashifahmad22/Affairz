import { createRequire } from 'node:module';
import { expect, test, type Page } from '@playwright/test';

/**
 * Real-browser checks of the development component gallery (/gallery.html): colour contrast and structure with axe,
 * no horizontal scroll, no third-party requests, theme independence from the device, and keyboard behaviour of the dialog.
 * The gallery is dev-only, so this runs against `pnpm --filter @affairz/web dev`, not a production build.
 */
const axeSource = createRequire(`${process.cwd()}/apps/web/package.json`).resolve('axe-core/axe.min.js');

async function runAxe(page: Page) {
  await page.addScriptTag({ path: axeSource });
  return page.evaluate(async () => {
    // @ts-expect-error axe is injected above
    const result = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] } });
    return result.violations.map((v: { id: string; impact: string; nodes: { target: string[] }[] }) => `${v.impact} ${v.id}: ${v.nodes.slice(0, 4).map((n) => n.target.join(' ')).join(' | ')}`);
  });
}

for (const theme of ['light', 'dark'] as const) {
  test.describe(`gallery, ${theme} theme`, () => {
    // The device scheme is set to the OPPOSITE on purpose: the app must follow its own setting, never the device.
    test.use({ colorScheme: theme === 'light' ? 'dark' : 'light' });

    test('uses the chosen theme, whatever the device prefers', async ({ page }) => {
      await page.goto(`/gallery.html?theme=${theme}`);
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      const paper = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
      expect(paper).toBe(theme === 'light' ? 'rgb(243, 244, 249)' : 'rgb(10, 13, 25)');
    });

    test('has no axe violations (including colour contrast)', async ({ page }) => {
      await page.goto(`/gallery.html?theme=${theme}`);
      await page.evaluate(() => document.fonts.ready);
      expect(await runAxe(page)).toEqual([]);
    });

    test('does not scroll sideways and makes no third-party request', async ({ page }) => {
      const hosts = new Set<string>();
      page.on('request', (r) => { if (!r.url().startsWith('data:')) hosts.add(new URL(r.url()).host); });
      await page.goto(`/gallery.html?theme=${theme}`);
      await page.evaluate(() => document.fonts.ready);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow).toBeLessThanOrEqual(0);
      expect([...hosts]).toEqual(['127.0.0.1:5173']);
    });
  });
}

test.describe('keyboard behaviour in a real browser', () => {
  test('dialog traps focus, closes with Escape and returns focus to its opener', async ({ page }) => {
    await page.goto('/gallery.html');
    const opener = page.getByRole('button', { name: 'Open dialog' });
    await opener.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog', { name: 'Add a revision note' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('textbox', { name: 'Note' })).toBeFocused(); // initialFocusRef
    for (let i = 0; i < 7; i++) { await page.keyboard.press('Tab'); expect(await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'))).toBe(true); }
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(opener).toBeFocused();
  });

  test('tabs respond to arrow keys', async ({ page }) => {
    await page.goto('/gallery.html');
    await page.getByRole('tab', { name: 'Read' }).focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.getByRole('tab', { name: 'Key facts' })).toBeFocused();
    await expect(page.getByRole('tab', { name: 'Key facts' })).toHaveAttribute('aria-selected', 'true');
  });

  test('every interactive control shows a visible focus ring when reached by keyboard', async ({ page }) => {
    await page.goto('/gallery.html');
    await page.waitForLoadState('networkidle'); // a cold dev server can still be loading the page when the first Tab is pressed
    const bad: string[] = [];
    let stops = 0;
    for (let i = 0; i < 80; i++) {
      await page.keyboard.press('Tab');
      const outline = await page.evaluate(() => { const el = document.activeElement as HTMLElement; const s = getComputedStyle(el); return { tag: el.tagName + (el.getAttribute('aria-label') ? `[${el.getAttribute('aria-label')}]` : ''), width: parseFloat(s.outlineWidth), style: s.outlineStyle }; });
      if (outline.tag === 'BODY') break; // reached the end of the page: focus leaves the document
      if (outline.style === 'none' || outline.width < 2) bad.push(`${i}:${outline.tag}`);
      stops++;
    }
    expect(stops).toBeGreaterThan(20); // the walk really covered the page
    expect(bad).toEqual([]);
  });
});
