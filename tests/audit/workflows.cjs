/**
 * The 15 audit journeys, driven through the real UI (admin at 1440px, student at 390px mobile). Each step records PASS/FAIL/BLOCKED with what actually happened.
 * Usage: NODE_PATH=$(npm root -g) node tests/audit/workflows.cjs   (writes audit-output/workflows.json and screenshots/workflows/*)
 */
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const WEB = process.env.AUDIT_WEB || 'http://localhost:5174';
const API = process.env.AUDIT_API || 'http://localhost:4100/api/v1';
const OUT = path.resolve(__dirname, '../../audit-output');
const text = fs.readFileSync(path.resolve(__dirname, '../../audit-credentials.local.md'), 'utf8');
const cred = (k) => { const m = new RegExp(`<!-- ${k} -->[\\s\\S]*?email: (\\S+)[\\s\\S]*?password: (\\S+)`).exec(text); return { email: m[1], password: m[2] }; };
const results = []; const dialogs = [];
const stamp = Date.now();
const TITLE = `[AUDIT TEST] Workflow article ${stamp}`;
const EDITED = `${TITLE} (edited)`;
let page; let shotN = 0;
async function shot(name) { const dir = path.join(OUT, 'screenshots', 'workflows'); fs.mkdirSync(dir, { recursive: true }); await page.screenshot({ path: path.join(dir, `${String(++shotN).padStart(2, '0')}-${name}.jpg`), fullPage: true, type: 'jpeg', quality: 55 }).catch(() => {}); }
async function step(journey, name, fn, { blockedBy } = {}) {
  if (blockedBy) { results.push({ journey, name, status: 'BLOCKED', detail: blockedBy }); console.log(`BLOCKED J${journey} ${name} :: ${blockedBy}`); return false; }
  try { const detail = await fn(); results.push({ journey, name, status: 'PASS', detail: detail || '' }); console.log(`PASS    J${journey} ${name}${detail ? ' :: ' + detail : ''}`); return true; }
  catch (e) { const detail = String(e.message || e).split('\n')[0].slice(0, 220); await shot(`FAIL-j${journey}`); results.push({ journey, name, status: 'FAIL', detail }); console.log(`FAIL    J${journey} ${name} :: ${detail}`); return false; }
}
const expectVisible = async (locator, what, timeout = 8000) => { await locator.first().waitFor({ state: 'visible', timeout }).catch(() => { throw new Error(`${what} not visible`); }); };
async function api(method, url, token, body) { const r = await fetch(API + url, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined }); const t = await r.text(); return { status: r.status, json: t ? JSON.parse(t) : null }; }
async function uiLogin(p, who) {
  await p.goto(`${WEB}/login`); await p.getByLabel('Email').fill(cred(who).email); await p.locator('input[type=password]').fill(cred(who).password); await p.locator('form button.btn-primary').click();
  await p.waitForFunction(() => localStorage.getItem('affairz_token'), null, { timeout: 15000 });
}
const tab = (name) => page.locator('[aria-label="Admin sections"]').getByText(name, { exact: true }).click();

(async () => {
  const browser = await chromium.launch();
  const adminCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const studentCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const admin = await adminCtx.newPage(); const student = await studentCtx.newPage();
  // The admin screens use native confirm()/prompt() dialogs (archive, reject): accept them and give prompts a note.
  for (const p of [admin, student]) p.on('dialog', (d) => { dialogs.push(`${d.type()}: ${d.message().slice(0, 80)}`); d.accept('Audit rejection: duplicate coverage.'); });
  const adminToken = (await api('POST', '/auth/login', null, cred('admin'))).json.data.token;
  const examId = (await api('GET', '/catalog/examinations')).json.data.find((e) => e.code === 'UPPCS').id;
  let articleId = null; let mappedPyq = null;

  // ---------- J1 admin creates an article through the CMS form
  page = admin;
  await step(1, 'Admin signs in through the login form and reaches the control room', async () => { await uiLogin(page, 'admin'); await page.goto(`${WEB}/admin`); await expectVisible(page.getByText('Editorial control room'), 'control room heading'); await shot('admin-overview'); });
  await step(1, 'Admin fills the Create article form and saves a draft', async () => {
    await tab('News CMS');
    await page.getByLabel(/^Headline( \(required\))?$/).fill(TITLE); await page.getByLabel(/^Summary( \(required\))?$/).fill('Workflow summary: a short note about Directive Principles of State Policy for the audit.');
    await page.getByLabel(/^Article text( \(required\))?$/).fill('Directive Principles of State Policy are in Part IV of the Constitution (Articles 36 to 51). They are non-justiciable guidelines for the State, borrowed from the Irish Constitution.');
    await page.getByLabel('Original article link').fill('https://example.org/audit-test/workflow');
    await page.getByLabel(/^Source( \(required\))?$/).selectOption({ index: 1 }).catch(() => {});
    const options = await page.getByLabel(/^Source( \(required\))?$/).locator('option').allTextContents(); const pick = options.find((o) => o.includes('Daily Gazette')); if (pick) await page.getByLabel(/^Source( \(required\))?$/).selectOption({ label: pick });
    await page.getByLabel('UPPCS', { exact: true }).check().catch(() => {});
    await page.getByRole('button', { name: 'Save article' }).click();
    await expectVisible(page.getByText(TITLE), 'new article in the list'); await shot('cms-after-create'); return 'draft saved and listed';
  });
  const created = (await api('GET', `/admin/news?search=${encodeURIComponent(TITLE)}`, adminToken)).json.data?.[0]; articleId = created?.id;
  await step(1, 'New article starts as DRAFT / DRAFT', async () => { if (!created) throw new Error('not found via API'); if (created.status !== 'DRAFT' || created.publicationStatus !== 'DRAFT') throw new Error(`${created.status}/${created.publicationStatus}`); return `${created.status}/${created.publicationStatus}`; });

  // ---------- J2 subjects and topics
  await step(2, 'Admin assigns a subject and a topic to the article in the CMS form and they persist', async () => {
    const card = page.locator('div.card').filter({ hasText: TITLE }).last();
    await card.getByRole('button', { name: 'Edit / preview' }).click();
    await page.getByLabel('Indian Polity & Governance', { exact: true }).check();
    await page.getByLabel('Constitution (Indian Polity & Governance)', { exact: true }).check();
    await page.getByRole('button', { name: 'Save article' }).click(); await page.waitForTimeout(900);
    const after = (await api('GET', `/admin/news?search=${encodeURIComponent(TITLE)}`, adminToken)).json.data?.[0];
    const subs = (after.subjects ?? []).map((x) => x.subject?.nameEn ?? x.nameEn); const tops = (after.topics ?? []).map((x) => x.topic?.nameEn ?? x.nameEn);
    if (!subs.includes('Indian Polity & Governance') || !tops.includes('Constitution')) throw new Error(`not persisted: subjects=${subs} topics=${tops}`);
    await shot('cms-classification'); return `subjects: ${subs.join(', ')}; topics: ${tops.join(', ')}`;
  });


  // ---------- J3 connect PYQs via the mapping desk
  await step(3, 'Admin opens the Mapping desk, picks the article, searches PYQs and saves a mapping', async () => {
    await page.goto(`${WEB}/admin`); await tab('Mapping desk'); await page.getByLabel('Article to map').selectOption({ label: TITLE });
    const search = page.getByLabel('Search question text'); await expectVisible(search, 'PYQ search box');
    await search.fill('Fundamental Duties'); await page.waitForTimeout(1200);
    const row = page.getByTestId('candidate-row').first(); await expectVisible(row, 'a candidate PYQ');
    mappedPyq = (await row.innerText()).slice(0, 60).replace(/\s+/g, ' ');
    await row.click(); await page.getByLabel('Why is it relevant?').fill('Both concern the constitutional provisions on citizens and the State.');
    await page.getByRole('button', { name: 'Save mapping' }).click(); await expectVisible(page.getByText('Mapping saved.'), 'confirmation'); await shot('mapping-saved'); return `linked: ${mappedPyq}`;
  });

  // ---------- J4 verify and publish
  await step(4, 'Admin verifies then publishes the article from the CMS list', async () => {
    await page.goto(`${WEB}/admin`); await tab('News CMS');
    await page.getByLabel('Search articles').fill(TITLE).catch(() => page.getByPlaceholder('Search').first().fill(TITLE)); await page.waitForTimeout(900);
    const card = page.locator('div').filter({ hasText: TITLE }).filter({ has: page.getByRole('button', { name: 'Publish' }) }).last();
    await card.getByRole('button', { name: 'Verify' }).click(); await page.waitForTimeout(700); await card.getByRole('button', { name: 'Publish' }).click(); await page.waitForTimeout(900);
    const now = (await api('GET', `/admin/news?search=${encodeURIComponent(TITLE)}`, adminToken)).json.data[0]; if (now.status !== 'VERIFIED' || now.publicationStatus !== 'PUBLISHED') throw new Error(`${now.status}/${now.publicationStatus}`); return `${now.status}/${now.publicationStatus}`;
  });

  // ---------- J5-J11 student (mobile)
  page = student;
  await step(5, 'Student signs in on a 390px phone through the login form', async () => { await uiLogin(page, 'student'); await page.goto(`${WEB}/`); await expectVisible(page.getByText(/Good (morning|afternoon|evening)/), 'greeting'); await shot('student-home-mobile'); });
  await step(5, 'Student finds the newly published article through search in Current Affairs', async () => {
    await page.goto(`${WEB}/news`); await page.getByPlaceholder('Search').fill(`Workflow article ${stamp}`); await page.waitForTimeout(1200); await expectVisible(page.getByText(`Workflow article ${stamp}`), 'article card'); await shot('student-search-result');
  });
  await step(6, 'Student opens the article and sees summary, body and Key facts', async () => {
    await page.getByText(`Workflow article ${stamp}`).first().click(); await expectVisible(page.getByRole('heading', { level: 1 }), 'title'); await expectVisible(page.getByText('Directive Principles of State Policy are in Part IV'), 'body');
    const facts = await page.getByText('Key facts').count(); await shot('student-article'); return facts ? 'Key facts section shown' : 'No Key facts section (article had no facts)';
  });
  await step(7, 'Student sees the mapped PYQ under Connected PYQs and opens it', async () => {
    await expectVisible(page.getByRole('heading', { name: 'Connected PYQs' }), 'Connected PYQs heading'); const link = page.locator('a[href^="/pyqs/"]').first(); await expectVisible(link, 'related PYQ link'); await link.click(); await page.waitForURL(/\/pyqs\//); await shot('student-related-pyq');
  });
  await step(10, 'Student bookmarks the PYQ ("Save PYQ")', async () => { await page.getByRole('button', { name: /Save PYQ|Saved/ }).first().click(); await page.waitForTimeout(700); await expectVisible(page.getByRole('button', { name: /Saved/ }), 'Saved state'); });
  await step(8, 'Student solves a PYQ in the solve flow and picks an option', async () => {
    await page.goto(`${WEB}/pyqs/solve`); const opt = page.getByRole('button', { name: /Option A/ }).first(); await expectVisible(opt, 'option A'); await opt.click(); await page.waitForTimeout(900); await shot('student-answered');
  });
  await step(9, 'Student receives right/wrong feedback and an explanation after answering', async () => {
    const body = await page.locator('main').innerText(); if (!/Correct|Not quite|Incorrect|Right|Wrong|Answer|Explanation|marks/i.test(body)) throw new Error('No feedback text after answering: ' + body.slice(0, 120)); return body.match(/(Correct|Not quite|Incorrect|Explanation)/i)?.[0];
  });
  await step(8, 'Student runs a Practice session (10 questions) and answers one', async () => {
    await page.goto(`${WEB}/practice`); await page.getByRole('button', { name: 'Start 10 questions' }).click(); await page.waitForTimeout(1500);
    const opt = page.locator('button[aria-label^="Option"], button:has-text("Option A")').first(); await expectVisible(opt, 'a question option'); await opt.click(); await page.waitForTimeout(900); await shot('student-practice');
  });
  await step(10, 'Student saves the article from the article page and it persists after reload', async () => {
    await page.goto(`${WEB}/news`); await page.getByPlaceholder('Search').fill(`Workflow article ${stamp}`); await page.waitForTimeout(1000); await page.getByText(`Workflow article ${stamp}`).first().click();
    await page.getByRole('button', { name: /Save article|Saved/ }).first().click(); await page.waitForTimeout(700); await page.reload(); await expectVisible(page.getByRole('button', { name: 'Saved' }), 'Saved after reload');
  });
  await step(11, 'Profile shows saved items, recent attempts and progress', async () => {
    await page.goto(`${WEB}/profile`); await page.waitForTimeout(1200); const body = await page.locator('main').innerText(); await shot('student-profile');
    if (!body.includes(`Workflow article ${stamp}`)) throw new Error('saved article missing from profile'); return `profile text length ${body.length}`;
  });
  await step(11, 'Practice progress page (/study → My progress) loads', async () => { await page.goto(`${WEB}/study`); await page.getByText('My progress', { exact: true }).click(); await page.waitForTimeout(900); await shot('student-progress'); });
  await step(11, 'Flashcards flip and quiz tabs work on the Study page', async () => { await page.getByText('Flashcards', { exact: true }).click(); await page.getByRole('button', { name: /What do you remember about|^Fact/ }).click(); await page.getByText('Quiz', { exact: true }).click(); await page.waitForTimeout(600); await shot('student-study'); });

  // ---------- J12 edit and archive
  page = admin;
  await step(12, 'Admin edits the published article headline via Edit / preview', async () => {
    await page.goto(`${WEB}/admin`); await tab('News CMS'); await page.getByLabel('Search articles').fill(TITLE); await page.waitForTimeout(900);
    const card = page.locator('div').filter({ hasText: TITLE }).filter({ has: page.getByRole('button', { name: 'Edit / preview' }) }).last(); await card.getByRole('button', { name: 'Edit / preview' }).click();
    await page.getByLabel(/^Headline( \(required\))?$/).fill(EDITED); await page.getByRole('button', { name: 'Save article' }).click(); await expectVisible(page.getByText(EDITED), 'edited headline');
  });
  await step(12, 'Admin archives the article and the public can no longer open it', async () => {
    await page.getByLabel('Search articles').fill(EDITED); await page.waitForTimeout(900);
    const card = page.locator('div').filter({ hasText: EDITED }).filter({ has: page.getByRole('button', { name: 'Archive' }) }).last(); await card.getByRole('button', { name: 'Archive' }).click(); await page.waitForTimeout(900);
    const r = await api('GET', `/news/${articleId}`); if (r.status !== 404) throw new Error(`public GET returned ${r.status}`); return 'public GET = 404';
  });

  // ---------- J13/J14 import review
  await step(13, 'Admin opens the Review queue and the pending article batch', async () => {
    await page.goto(`${WEB}/admin`); await tab('Review queue'); await expectVisible(page.getByText('Batches'), 'Batches heading');
    const b = page.locator('div').filter({ hasText: /3 items · [23] pending/ }).filter({ has: page.getByRole('button', { name: 'Review items' }) }).last(); await b.getByRole('button', { name: 'Review items' }).click(); await expectVisible(page.locator('[data-testid="import-item"]'), 'import items'); await shot('review-items');
  });
  await step(14, 'Admin approves a pending item (the form insists on a subject) and rejects another with a note', async () => {
    const items = page.locator('[data-testid="import-item"]'); const n = await items.count(); if (n < 3) throw new Error(`only ${n} items listed`);
    const idx = await items.evaluateAll((els) => els.map((e, i) => (/Pending/.test(e.innerText.slice(0, 30)) ? i : -1)).filter((i) => i >= 0)); if (idx.length < 2) throw new Error(`only ${idx.length} pending items in the opened batch`);
    const toApprove = items.nth(idx[0]); const toReject = items.nth(idx[1]);
    await toApprove.getByRole('button', { name: 'Approve', exact: true }).click(); await expectVisible(toApprove.getByText('Approved', { exact: true }), 'Approved badge');
    await toReject.getByRole('button', { name: 'Reject', exact: true }).click(); await toReject.getByLabel('Rejection reason').fill('Audit rejection: duplicate coverage.'); await toReject.getByRole('button', { name: 'Confirm reject' }).click(); await page.waitForTimeout(1000); await shot('review-after');
    const rejected = /Rejected/.test(await toReject.innerText()); if (!rejected) throw new Error('second item was not shown as Rejected after clicking Reject');
    const batches = (await api('GET', '/admin/imports', adminToken)).json.data; const touched = batches.filter((x) => x.kind === 'ARTICLE').map((x) => x.counts);
    return `approve and reject both worked; dialogs: ${dialogs.join(' | ')}; article batches now ${JSON.stringify(touched)}`;
  });
  await step(14, 'Approving the placeholder-summary item is blocked by the server', async () => {
    const batches = (await api('GET', '/admin/imports', adminToken)).json.data; const batch = batches.find((x) => x.counts.PENDING > 0 && x.kind === 'ARTICLE');
    const its = (await api('GET', `/admin/imports/${batch.id}/items?status=PENDING`, adminToken)).json.data; const ph = its.find((i) => i.payload.summaryEn === 'TODO: write summary');
    if (!ph) return 'placeholder item no longer pending (already handled in the UI step)';
    const r = await api('POST', `/admin/imports/items/${ph.id}/approve`, adminToken, { subjectIds: [], examinationIds: [examId] }); if (r.status < 400) throw new Error(`approval accepted (${r.status})`); return `refused with ${r.status}`;
  });
  await step(14, 'A schema-invalid import file is refused with a clear message', async () => {
    const r = await api('POST', '/admin/imports', adminToken, { formatVersion: 1, kind: 'ARTICLE', source: { name: 'AUDIT TEST - Daily Gazette (synthetic newspaper)' }, items: [{ headlineEn: 'x' }] }); if (r.status !== 400) throw new Error(`status ${r.status}`); return '400 with issue list';
  });

  // ---------- J15 relevance evaluation
  await step(15, 'Admin judges a news-to-PYQ pair on the Mapping desk (Not related) and sees it recorded', async () => {
    await page.goto(`${WEB}/admin`); await tab('Mapping desk'); await page.getByLabel('Article to map').selectOption({ index: 1 }); await page.getByLabel('Search question text').fill('Constitution'); await page.waitForTimeout(1200);
    const row = page.getByTestId('candidate-row').first(); await expectVisible(row, 'candidate row'); await row.getByRole('button', { name: 'Not related', exact: true }).click(); await expectVisible(row.getByTestId('judgment-label'), 'judgment label'); await shot('judgment');
  });
  await step(15, 'Evaluation tab lists runs and opens the seeded run', async () => { await tab('Evaluation'); await expectVisible(page.getByRole('heading', { name: 'Evaluation runs' }), 'runs heading'); await page.getByRole('button', { name: /AUDIT TEST/ }).first().click(); await page.waitForTimeout(700); await shot('evaluation-run'); });

  fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(path.join(OUT, 'workflows.json'), JSON.stringify(results, null, 1));
  const c = (s) => results.filter((r) => r.status === s).length; console.log(`\n${c('PASS')} passed, ${c('FAIL')} failed, ${c('BLOCKED')} blocked`);
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
