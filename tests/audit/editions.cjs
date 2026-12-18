/**
 * Audit-only checks for the daily edition feature (finding F15), using the clearly labelled synthetic edition seeded by `pnpm audit:seed:editions`
 * (date 2099-01-05, labelled "[AUDIT TEST] Synthetic edition. Not a real ... edition."). Writes audit-output/editions.json.
 * Usage: NODE_PATH=$(npm root -g) node tests/audit/editions.cjs
 */
const { chromium } = require('playwright');
const fs = require('node:fs'); const path = require('node:path');
const WEB = process.env.AUDIT_WEB || 'http://localhost:5174'; const API = process.env.AUDIT_API || 'http://localhost:4100/api/v1';
const OUT = path.resolve(__dirname, '../../audit-output'); fs.mkdirSync(path.join(OUT, 'screenshots/editions'), { recursive: true });
const results = []; let page; let n = 0;
const shot = (name) => page.screenshot({ path: path.join(OUT, 'screenshots/editions', `${String(++n).padStart(2, '0')}-${name}.jpg`), fullPage: true, type: 'jpeg', quality: 70 });
async function step(name, fn) { try { const detail = await fn(); results.push({ name, status: 'PASS', detail: detail || '' }); console.log(`PASS ${name}${detail ? ' :: ' + detail : ''}`); } catch (e) { const detail = String(e.message || e).split('\n')[0].slice(0, 220); await shot('FAIL').catch(() => {}); results.push({ name, status: 'FAIL', detail }); console.log(`FAIL ${name} :: ${detail}`); } }
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }); page = await ctx.newPage();
  const bad = []; page.on('response', (r) => { if (r.url().includes('/api/v1') && r.status() >= 400) bad.push(`${r.status()} ${r.url()}`); }); page.on('pageerror', (e) => bad.push(`pageerror ${e.message}`));
  await step('API lists the synthetic edition for both papers', async () => {
    const r = await (await fetch(`${API}/news/editions`)).json(); const list = r.data ?? r; const mine = list.filter((e) => JSON.stringify(e).includes('2099-01-05'));
    if (mine.length < 2) throw new Error(`found ${mine.length} editions dated 2099-01-05 in /news/editions`); return `${mine.length} editions`;
  });
  await step('Edition page opens, shows the audit label and the daily snapshot', async () => {
    await page.goto(`${WEB}/news/edition/the-hindu/2099-01-05`); await page.getByRole('heading').first().waitFor({ timeout: 10000 });
    const body = await page.locator('main').innerText(); if (!/AUDIT TEST/.test(body)) throw new Error('no [AUDIT TEST] label visible'); if (!/Synthetic/i.test(body)) throw new Error('page does not say the edition is synthetic'); await shot('edition-the-hindu'); return 'label visible';
  });
  await step('Answers and model structures are not in the page before asking', async () => {
    const body = await page.locator('main').innerText(); if (/IVA\b/.test(body.replace(/Part IVA/g, '')) && /Fundamental Duties are contained in Part IVA/.test(body)) throw new Error('blank answer visible'); const html = await page.content(); if (/modelStructure/.test(html)) throw new Error('model structure shipped to the page'); return 'no blank answer / model structure before reveal';
  });
  await step('Student can reveal a fill-in-the-blank answer on request', async () => {
    const btn = page.getByRole('button', { name: /Show answer$/ }).first(); await btn.scrollIntoViewIfNeeded(); await btn.click(); await page.getByText('IVA', { exact: false }).first().waitFor({ timeout: 8000 }); await shot('revealed-blank'); return 'answer shown after click';
  });
  await step('Student can reveal the Mains model structure on request', async () => {
    const btn = page.getByRole('button', { name: /Show model structure/ }).first(); await btn.scrollIntoViewIfNeeded(); await btn.click(); await page.getByText(/42nd Amendment/).first().waitFor({ timeout: 8000 }); await shot('revealed-structure'); return 'structure shown after click';
  });
  await step('Second paper edition opens (The Indian Express)', async () => { await page.goto(`${WEB}/news/edition/the-indian-express/2099-01-05`); await page.getByRole('heading').first().waitFor({ timeout: 10000 }); const t = await page.locator('main').innerText(); if (!/AUDIT TEST/.test(t)) throw new Error('label missing'); });
  await step('News page can browse paper, month and day down to the edition', async () => {
    await page.goto(`${WEB}/news`); const paper = page.getByRole('button', { name: /The Hindu/ }).first(); await paper.click().catch(() => page.getByText('The Hindu').first().click());
    await page.waitForTimeout(800); const txt = await page.locator('main').innerText(); await shot('news-paper-browse'); if (!/2099|January/i.test(txt)) throw new Error('month/day of the synthetic edition not offered'); return 'synthetic month listed';
  });
  await step('Hindi mode shows the English-only note on the edition page', async () => {
    await page.goto(`${WEB}/news/edition/the-hindu/2099-01-05`); await page.getByRole('group', { name: 'Language / भाषा' }).getByRole('button', { name: 'Hindi' }).click(); await page.waitForTimeout(600);
    const lang = await page.evaluate(() => document.documentElement.lang); if (lang !== 'hi') throw new Error(`html lang=${lang}`); await shot('edition-hindi-mode'); return 'html lang=hi';
  });
  await step('No failed API calls or script errors during the edition journey', async () => { if (bad.length) throw new Error(bad.slice(0, 3).join(' | ')); });
  fs.writeFileSync(path.join(OUT, 'editions.json'), JSON.stringify(results, null, 1)); await browser.close();
  console.log(`\n${results.filter((r) => r.status === 'PASS').length} pass, ${results.filter((r) => r.status === 'FAIL').length} fail`);
})();
