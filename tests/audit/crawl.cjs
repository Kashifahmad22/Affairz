/**
 * Browser crawl for the audit: logs in through the real login form, then loads every route at six viewports (light mode) and two more in dark mode,
 * capturing full-page screenshots, console errors, failed or error API calls, horizontal overflow and basic accessibility signals.
 * Usage: NODE_PATH=$(npm root -g) AUDIT_WEB=http://localhost:5174 AUDIT_API=http://localhost:4100/api/v1 node tests/audit/crawl.cjs
 * Output (gitignored): audit-output/screenshots/**, audit-output/crawl.json
 */
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const WEB = process.env.AUDIT_WEB || 'http://localhost:5174';
const API = process.env.AUDIT_API || 'http://localhost:4100/api/v1';
const OUT = path.resolve(__dirname, '../../audit-output');
const creds = (() => {
  const text = fs.readFileSync(path.resolve(__dirname, '../../audit-credentials.local.md'), 'utf8');
  const get = (k) => { const m = new RegExp(`<!-- ${k} -->[\\s\\S]*?email: (\\S+)[\\s\\S]*?password: (\\S+)`).exec(text); return { email: m[1], password: m[2] }; };
  return { admin: get('admin'), student: get('student') };
})();
const VIEWPORTS = [[375, 812], [390, 844], [768, 1024], [1024, 768], [1440, 900], [1920, 1080]];
const ADMIN_TABS = ['Overview', 'News CMS', 'PYQ editor', 'Subjects & topics', 'Mapping desk', 'Sources', 'Review queue', 'Evaluation', 'Question drafts', 'Students'];

async function apiLogin(who) {
  const r = await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(creds[who]) });
  return (await r.json()).data.token;
}
async function ids() {
  const s = await apiLogin('student');
  const get = async (u) => (await (await fetch(API + u, { headers: { authorization: `Bearer ${s}` } })).json()).data;
  const feed = await get('/news?pageSize=40');
  const article = feed.find((a) => a.headlineEn.startsWith('[AUDIT TEST]') && a.headlineHi) || feed[0];
  const pyqs = await get('/pyqs?pageSize=5&year=2021');
  return { article: article.id, pyq: pyqs[0].id };
}

function studentRoutes(id) {
  return [['/', 'home'], ['/news', 'news'], [`/news/${id.article}`, 'news-detail'], ['/pyqs', 'pyqs'], [`/pyqs/${id.pyq}`, 'pyq-detail'], ['/pyqs/solve', 'pyq-solve'], ['/patterns', 'patterns'], ['/practice', 'practice'], ['/study', 'study'], ['/profile', 'profile']];
}

async function uiLogin(browser, who) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await page.goto(`${WEB}/login`);
  await page.getByLabel('Email').fill(creds[who].email);
  await page.locator('input[type=password]').fill(creds[who].password);
  await page.locator('form button.btn-primary').click();
  await page.waitForFunction(() => localStorage.getItem('affairz_token'), null, { timeout: 15000 });
  const state = await ctx.storageState();
  await ctx.close();
  return state;
}

async function inspect(page) {
  return page.evaluate(() => {
    const w = document.documentElement;
    const nameOf = (el) => (el.getAttribute('aria-label') || el.textContent || el.getAttribute('title') || '').trim();
    return {
      overflowX: w.scrollWidth > window.innerWidth + 1, scrollWidth: w.scrollWidth, innerWidth: window.innerWidth,
      h1: document.querySelectorAll('h1').length, lang: document.documentElement.lang,
      imgNoAlt: document.querySelectorAll('img:not([alt])').length,
      unnamedButtons: [...document.querySelectorAll('button, a[href]')].filter((el) => !nameOf(el) && !el.querySelector('img[alt]')).length,
      unlabelledInputs: [...document.querySelectorAll('input:not([type=hidden]), select, textarea')].filter((el) => !(el.getAttribute('aria-label') || el.id && document.querySelector(`label[for="${el.id}"]`) || el.closest('label') || el.getAttribute('placeholder'))).length,
      smallTargets: [...document.querySelectorAll('button, a[href], select, input')].filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && (r.height < 32 || r.width < 32); }).length,
      text: document.body.innerText.slice(0, 160).replace(/\s+/g, ' '),
    };
  });
}

async function visit(page, role, vpName, scheme, label, action) {
  const issues = { console: [], pageErrors: [], failedRequests: [], badResponses: [] };
  const onConsole = (m) => { if (m.type() === 'error') issues.console.push(m.text().slice(0, 200)); };
  const onPageError = (e) => issues.pageErrors.push(String(e).slice(0, 200));
  const onFailed = (r) => issues.failedRequests.push(`${r.method()} ${r.url().replace(API, '')} ${r.failure()?.errorText}`);
  const onResponse = (r) => { if (r.status() >= 400 && r.url().startsWith(API)) issues.badResponses.push(`${r.status()} ${r.request().method()} ${r.url().replace(API, '')}`); };
  page.on('console', onConsole); page.on('pageerror', onPageError); page.on('requestfailed', onFailed); page.on('response', onResponse);
  const started = Date.now();
  let error = null;
  try { await action(); await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {}); await page.waitForTimeout(400); } catch (e) { error = String(e).slice(0, 200); }
  const ms = Date.now() - started;
  const dir = path.join(OUT, 'screenshots', role, `${vpName}${scheme === 'dark' ? '-dark' : ''}`);
  fs.mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: path.join(dir, `${label}.jpg`), fullPage: true, type: 'jpeg', quality: 55 }).catch(() => {});
  const info = await inspect(page).catch(() => ({}));
  page.off('console', onConsole); page.off('pageerror', onPageError); page.off('requestfailed', onFailed); page.off('response', onResponse);
  return { role, viewport: vpName, scheme, page: label, url: page.url().replace(WEB, ''), loadMs: ms, error, ...info, issues };
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const id = await ids();
  const states = { student: await uiLogin(browser, 'student'), admin: await uiLogin(browser, 'admin') };
  console.log('Both accounts logged in through the login form.');
  const results = [];
  // AUDIT_RUN=375:light limits the crawl to one viewport (the API's auth rate limit of 50 calls per 15 minutes per IP is shared by /auth/me, so the driver restarts the local API between runs).
  const all = VIEWPORTS.map(([w, h]) => [w, h, 'light']).concat([[390, 844, 'dark'], [1440, 900, 'dark']]);
  const only = process.env.AUDIT_RUN; const runs = only ? all.filter(([w, , s]) => `${w}:${s}` === only) : all;
  for (const [w, h, scheme] of runs) {
    const LANG = process.env.AUDIT_LANG === 'hi' ? 'hi' : null; // AUDIT_LANG=hi crawls with the Hindi language chosen
    const vp = LANG ? `${w}-hi` : `${w}`;
    // anonymous
    {
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, colorScheme: scheme });
      if (LANG) await ctx.addInitScript(() => localStorage.setItem('affairz_language', 'hi'));
      const page = await ctx.newPage();
      for (const [route, name] of [['/login', 'login'], ['/signup', 'signup'], ['/', 'home'], ['/news', 'news'], ['/pyqs', 'pyqs'], ['/practice', 'practice'], ['/admin', 'admin-blocked'], ['/profile', 'profile-blocked']]) {
        results.push(await visit(page, 'anonymous', vp, scheme, name, () => page.goto(WEB + route)));
      }
      await ctx.close();
    }
    for (const who of ['student', 'admin']) {
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, colorScheme: scheme, storageState: states[who] });
      if (LANG) await ctx.addInitScript(() => localStorage.setItem('affairz_language', 'hi'));
      const page = await ctx.newPage();
      if (who === 'student') {
        for (const [route, name] of studentRoutes(id)) results.push(await visit(page, who, vp, scheme, name, () => page.goto(WEB + route)));
        results.push(await visit(page, who, vp, scheme, 'admin-blocked', () => page.goto(WEB + '/admin')));
      } else {
        await page.goto(WEB + '/admin');
        for (const tab of ADMIN_TABS) {
          const slug = 'admin-' + tab.toLowerCase().replace(/[^a-z]+/g, '-');
          results.push(await visit(page, who, vp, scheme, slug, async () => { if (!page.url().endsWith('/admin')) await page.goto(WEB + '/admin'); await page.locator('[aria-label="Admin sections"]').getByText(tab, { exact: true }).click(); }));
        }
        for (const [route, name] of studentRoutes(id).slice(0, 5)) results.push(await visit(page, who, vp, scheme, 'as-admin-' + name, () => page.goto(WEB + route)));
      }
      await ctx.close();
    }
    console.log(`viewport ${w} ${scheme} done (${results.length} page loads so far)`);
  }
  fs.writeFileSync(path.join(OUT, only ? `crawl-${only.replace(':', '-')}${process.env.AUDIT_LANG === 'hi' ? '-hi' : ''}.json` : 'crawl.json'), JSON.stringify(results, null, 1));
  await browser.close();
  const bad = results.filter((r) => r.error || r.issues.pageErrors.length || r.issues.console.length || r.issues.failedRequests.length);
  console.log(`${results.length} page loads, ${bad.length} with errors, ${results.filter((r) => r.overflowX).length} with horizontal overflow`);
})().catch((e) => { console.error(e); process.exit(1); });
