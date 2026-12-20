/**
 * API security and reliability checks against the audit environment. Never sends real data; creates one throwaway student to prove data scoping.
 * Usage: AUDIT_API=http://localhost:4100/api/v1 node tests/audit/security.cjs     (writes audit-output/security.json)
 */
const fs = require('node:fs');
const path = require('node:path');
const jwt = (() => { try { return require('jsonwebtoken'); } catch { return require(path.resolve(__dirname, '../../apps/api/node_modules/jsonwebtoken')); } })();
const API = process.env.AUDIT_API || 'http://localhost:4100/api/v1';
const ORIGIN = API.replace(/\/api\/v1$/, '');
const text = fs.readFileSync(path.resolve(__dirname, '../../audit-credentials.local.md'), 'utf8');
const cred = (k) => { const m = new RegExp(`<!-- ${k} -->[\\s\\S]*?email: (\\S+)[\\s\\S]*?password: (\\S+)`).exec(text); return { email: m[1], password: m[2] }; };
const results = [];
const check = (id, name, pass, detail = '') => { results.push({ id, name, pass: !!pass, detail }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${id} ${name}${detail ? ' :: ' + detail : ''}`); };
async function req(method, url, { token, body, headers, raw } = {}) {
  const res = await fetch(API + url, { method, headers: { ...(body !== undefined && !raw ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers }, body: body === undefined ? undefined : raw ? body : JSON.stringify(body) });
  const t = await res.text(); let json = null; try { json = JSON.parse(t); } catch {}
  return { status: res.status, json, text: t, headers: res.headers };
}
const FORBIDDEN_KEYS = ['correctOptionId', 'correctLabel', 'sourceText', 'structuredData', 'reviewedById', 'passwordHash'];

(async () => {
  const admin = (await req('POST', '/auth/login', { body: cred('admin') })).json.data;
  const student = (await req('POST', '/auth/login', { body: cred('student') })).json.data;
  check('S01', 'Admin login returns role ADMIN, student login returns role STUDENT', admin.user.role === 'ADMIN' && student.user.role === 'STUDENT');
  const A = admin.token, S = student.token;

  // --- Authentication / authorisation matrix
  const adminGets = ['/admin/dashboard', '/admin/students', '/admin/news', '/admin/pyqs', '/admin/sources', '/admin/imports', '/admin/eval/judgments?currentAffairId=00000000-0000-4000-8000-000000000000', '/admin/eval/runs', '/admin/eval/export', '/admin/news/question-drafts', '/admin/news/question-audit'];
  const anon = await Promise.all(adminGets.map((u) => req('GET', u)));
  check('S02', 'Unauthenticated requests to every admin GET endpoint return 401', anon.every((r) => r.status === 401), anon.map((r, i) => `${adminGets[i]}=${r.status}`).filter((x) => !x.endsWith('401')).join(' '));
  const asStudent = await Promise.all(adminGets.map((u) => req('GET', u, { token: S })));
  check('S03', 'Student token on every admin GET endpoint returns 403', asStudent.every((r) => r.status === 403), asStudent.map((r, i) => `${adminGets[i]}=${r.status}`).filter((x) => !x.endsWith('403')).join(' '));
  const asAdmin = await Promise.all(adminGets.map((u) => req('GET', u, { token: A })));
  check('S04', 'Admin token on the same endpoints returns 200', asAdmin.every((r) => r.status === 200), asAdmin.map((r, i) => `${adminGets[i]}=${r.status}`).filter((x) => !x.endsWith('200')).join(' '));
  const writes = [['POST', '/admin/news', {}], ['POST', '/admin/pyqs', {}], ['POST', '/admin/sources', {}], ['POST', '/admin/imports', {}], ['PUT', '/admin/eval/judgments?currentAffairId=00000000-0000-4000-8000-000000000000', {}], ['POST', '/admin/subjects', {}], ['POST', '/admin/news/question-drafts/publish', {}], ['POST', '/admin/news/practice-questions/bulk-delete', { ids: [] }]];
  const w = await Promise.all(writes.map(([m, u, b]) => req(m, u, { token: S, body: b })));
  check('S05', 'Student token on admin write endpoints returns 403 (not 400/500, so the role check runs before validation)', w.every((r) => r.status === 403), w.map((r, i) => `${writes[i][1]}=${r.status}`).filter((x) => !x.endsWith('403')).join(' '));
  const wa = await Promise.all(writes.map(([m, u, b]) => req(m, u, { body: b })));
  check('S06', 'Unauthenticated admin write attempts return 401', wa.every((r) => r.status === 401));
  const priv = await Promise.all([['GET', '/bookmarks'], ['GET', '/practice/attempts'], ['GET', '/practice/stats'], ['GET', '/practice/progress'], ['GET', '/auth/me']].map(([m, u]) => req(m, u)));
  check('S07', 'Student-only endpoints (bookmarks, attempts, stats, progress, /auth/me) return 401 without a token', priv.every((r) => r.status === 401), priv.map((r) => r.status).join(','));

  // --- Registration cannot create admins
  const stamp = Date.now();
  const reg = await req('POST', '/auth/register', { body: { email: `audit.scope.${stamp}@example.org`, password: 'Aud1t-Scope-Pass!', name: 'Audit Scope Temp', role: 'ADMIN' } });
  check('S08', 'Public registration ignores a role field: new account is STUDENT', reg.status === 201 && reg.json.data.user.role === 'STUDENT', `status ${reg.status} role ${reg.json?.data?.user?.role}`);
  const B = reg.json?.data?.token;
  check('S09', 'Self-registered account cannot reach admin APIs', (await req('GET', '/admin/dashboard', { token: B })).status === 403);
  const dup = await req('POST', '/auth/register', { body: { email: `AUDIT.SCOPE.${stamp}@EXAMPLE.ORG`, password: 'Aud1t-Scope-Pass!' } });
  check('S10', 'Duplicate email (different case) is rejected with 409', dup.status === 409, `status ${dup.status}`);
  const weak = await req('POST', '/auth/register', { body: { email: `weak.${stamp}@example.org`, password: 'short' } });
  check('S11', 'Short password is rejected (400)', weak.status === 400, `status ${weak.status}`);
  const badEmail = await req('POST', '/auth/register', { body: { email: 'not-an-email', password: 'LongEnough123' } });
  check('S12', 'Invalid email is rejected (400)', badEmail.status === 400);
  const wrong = await req('POST', '/auth/login', { body: { email: cred('student').email, password: 'definitely-wrong-password' } });
  const unknown = await req('POST', '/auth/login', { body: { email: `nobody.${stamp}@example.org`, password: 'definitely-wrong-password' } });
  check('S13', 'Wrong password and unknown email give the same 401 message (no account enumeration)', wrong.status === 401 && unknown.status === 401 && wrong.json.error.message === unknown.json.error.message);
  const me = await req('GET', '/auth/me', { token: S });
  check('S14', '/auth/me never returns passwordHash', me.status === 200 && !('passwordHash' in me.json.data) && !/passwordHash/.test(me.text));

  // --- Token handling
  check('S15', 'Garbage bearer token returns 401', (await req('GET', '/auth/me', { token: 'not.a.jwt' })).status === 401);
  const forged = jwt.sign({ id: admin.user.id, role: 'ADMIN' }, 'wrong-secret-wrong-secret');
  check('S16', 'Admin token forged with a different secret is rejected', (await req('GET', '/admin/dashboard', { token: forged })).status === 401);
  const none = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url') + '.' + Buffer.from(JSON.stringify({ id: admin.user.id, role: 'ADMIN' })).toString('base64url') + '.';
  check('S17', 'Unsigned (alg=none) token is rejected', (await req('GET', '/admin/dashboard', { token: none })).status === 401);
  const tampered = S.split('.'); tampered[1] = Buffer.from(JSON.stringify({ id: student.user.id, role: 'ADMIN', iat: 1, exp: 9999999999 })).toString('base64url');
  check('S18', 'Student token with the payload edited to role ADMIN is rejected', (await req('GET', '/admin/dashboard', { token: tampered.join('.') })).status === 401);

  // --- Answer leakage and unpublished content (public + student responses)
  const feed = (await req('GET', '/news?pageSize=50')).json.data;
  const titles = feed.map((a) => a.headlineEn);
  const hidden = ['CMS draft', 'CMS pending review', 'CMS rejected', 'CMS archived', 'Governor:', 'Placeholder article', 'Weak duplicate'];
  check('S19', 'Public news feed shows no draft, pending, rejected, archived or unapproved import articles', !titles.some((t) => hidden.some((h) => t.includes(h))), titles.filter((t) => hidden.some((h) => t.includes(h))).join(' | '));
  const all = (await req('GET', '/admin/news?pageSize=100', { token: A })).json.data;
  const hiddenIds = all.filter((a) => a.headlineEn.startsWith('[AUDIT TEST]') && (a.publicationStatus !== 'PUBLISHED' || a.status !== 'VERIFIED'));
  const detail = await Promise.all(hiddenIds.map((a) => req('GET', `/news/${a.id}`)));
  check('S20', `Direct URL of ${hiddenIds.length} unpublished articles returns 404 to the public`, hiddenIds.length > 0 && detail.every((r) => r.status === 404), detail.map((r) => r.status).join(','));
  const related = await Promise.all(hiddenIds.map((a) => req('GET', `/news/${a.id}/related-pyqs`)));
  check('S21', 'related-pyqs of unpublished articles is not served', related.every((r) => r.status === 404 || (r.json?.data ?? []).length === 0), related.map((r) => r.status).join(','));
  const pub = feed.find((a) => a.headlineEn.includes('Fundamental Duties'));
  const art = await req('GET', `/news/${pub.id}`);
  const leaks = (res) => FORBIDDEN_KEYS.filter((k) => new RegExp(`"${k}"`).test(res.text));
  check('S22', 'Published article detail (with practice questions) exposes no answer key, sourceText, reviewer or AI flag', leaks(art).length === 0, leaks(art).join(','));
  check('S22b', 'Remediated F16: internal aiDrafted metadata is not sent to students', !/"aiDrafted"/.test(art.text), 'absent from /news/:id');
  const synth = (await req('GET', '/admin/pyqs?search=AUDIT%20TEST', { token: A })).json.data;
  const hiddenPyq = synth.filter((q) => q.publicationStatus !== 'PUBLISHED');
  const hp = await Promise.all(hiddenPyq.map((q) => req('GET', `/pyqs/${q.id}`)));
  check('S23', `Direct URL of ${hiddenPyq.length} unpublished PYQs returns 404`, hiddenPyq.length >= 2 && hp.every((r) => r.status === 404), hp.map((r) => r.status).join(','));
  const pyqList = await req('GET', '/pyqs?pageSize=50');
  check('S24', 'PYQ list exposes no correctOptionId / explanation before an attempt', leaks(pyqList).length === 0 && !/"explanationEn"/.test(pyqList.text), leaks(pyqList).join(','));
  const one = await req('GET', `/pyqs/${pyqList.json.data[0].id}`);
  check('S25', 'PYQ detail exposes no correct answer or explanation before an attempt', leaks(one).length === 0 && !/"explanationEn"/.test(one.text), leaks(one).join(','));
  const sess = await req('GET', '/practice/session?count=20', { token: S });
  check('S26', 'Practice session questions carry no answer or explanation', leaks(sess).length === 0 && !/"explanationEn"/.test(sess.text), leaks(sess).join(','));
  const quiz = await req('GET', '/news/quiz?limit=30');
  check('S27', 'Current-affairs quiz carries no answer or explanation', leaks(quiz).length === 0 && !/"explanationEn"/.test(quiz.text), leaks(quiz).join(','));
  const study = await req('GET', '/news/study?limit=30');
  check('S28', 'Study feed carries no answer key', leaks(study).length === 0);
  const draftQ = (await req('GET', '/admin/news/question-drafts', { token: A })).json.data;
  const quizText = quiz.text + art.text + sess.text;
  check('S29', 'Unpublished question draft text never appears in student-facing responses', !quizText.includes('Which Committee recommended the inclusion of Fundamental Duties'), `${(draftQ ?? []).length} drafts held`);
  const q0 = sess.json.data.questions.find((q) => q.kind !== 'CA');
  const check1 = await req('POST', '/practice/check', { body: { pyqQuestionId: q0.id, selectedOptionId: q0.options[0].id, mode: 'PRACTICE' } });
  check('S30', 'Answer is revealed only after a submitted attempt (/practice/check returns the key for the submitted answer)', check1.status === 200 && 'correctOptionId' in check1.json.data);
  const strangers = await req('POST', '/practice/attempts', { body: { pyqQuestionId: q0.id, selectedOptionId: q0.options[0].id } });
  check('S31', 'Saving an attempt requires sign-in (401)', strangers.status === 401);

  // --- Data scoping
  const b1 = await req('GET', '/bookmarks', { token: B });
  const s1 = await req('GET', '/bookmarks', { token: S });
  check('S32', 'A second student sees none of the audit student\'s bookmarks', JSON.stringify(b1.json.data).length < 80 && s1.text.length > b1.text.length, `student A ${s1.text.length}b vs B ${b1.text.length}b`);
  const att = await req('GET', '/practice/attempts', { token: B });
  check('S33', 'A second student sees none of the audit student\'s attempts', (att.json.data?.length ?? att.json.data?.items?.length ?? 0) === 0, att.text.slice(0, 80));
  const stats = await req('GET', '/practice/stats', { token: B });
  check('S34', 'Second student\'s stats are zero (not the audit student\'s)', /"attempted":0|"total":0|"attempts":0|\[\]/.test(stats.text) || stats.text.length < 400, stats.text.slice(0, 120));
  const del = await req('DELETE', `/bookmarks/news/${pub.id}`, { token: B });
  const s2 = await req('GET', '/bookmarks', { token: S });
  check('S35', 'Deleting a bookmark as another student does not remove the first student\'s bookmark', s2.text === s1.text, `delete status ${del.status}`);
  const studentsList = await req('GET', '/admin/students/' + student.user.id + '/audit', { token: S });
  check('S36', 'Student cannot read the admin per-student audit view', studentsList.status === 403);

  // --- Invalid input handling
  const probes = [
    ['malformed id', 'GET', '/news/not-a-uuid'], ['malformed pyq id', 'GET', '/pyqs/zzz'], ['unknown uuid', 'GET', '/news/00000000-0000-4000-8000-000000000000'],
    ['SQL-ish search', 'GET', "/news?search=%27%3B%20DROP%20TABLE%20%22User%22%3B--"], ['huge page', 'GET', '/pyqs?page=99999999&pageSize=100000'], ['negative page', 'GET', '/pyqs?page=-5'], ['unknown route', 'GET', '/does-not-exist'], ['unknown admin route', 'GET', '/admin/nope'],
  ];
  const pr = [];
  for (const [n, m, u] of probes) { const r = await req(m, u, { token: n.includes('admin') ? A : undefined }); pr.push([n, r.status, /stack|at \S+ \(/.test(r.text)]); }
  check('S37', 'Malformed / hostile query inputs never return 500 or a stack trace', pr.every(([, s, st]) => s < 500 && !st), pr.map(([n, s]) => `${n}=${s}`).join(' '));
  const badJson = await req('POST', '/auth/login', { body: '{"email": ', raw: true, headers: { 'content-type': 'application/json' } });
  check('S38', 'Invalid JSON body returns 400 with no stack trace', badJson.status === 400 && !/at \S+ \(/.test(badJson.text), `status ${badJson.status}`);
  const big = await req('POST', '/auth/login', { body: { email: 'a@b.co', password: 'x'.repeat(2_000_000) } });
  check('S39', 'Oversized request body is refused (413)', big.status === 413, `status ${big.status}`);
  const badImport = await req('POST', '/admin/imports', { token: A, body: { formatVersion: 1, kind: 'ARTICLE', source: { name: 'No Such Source' }, items: [] } });
  check('S40', 'Invalid import document is refused with 400 and issues listed', badImport.status === 400 && !!badImport.json?.error);
  const badAnswer = await req('POST', '/practice/attempts', { token: S, body: { pyqQuestionId: q0.id, selectedOptionId: '00000000-0000-4000-8000-000000000000', mode: 'PRACTICE' } });
  check('S41', 'Submitting an option that does not belong to the question is refused (400)', badAnswer.status === 400, `status ${badAnswer.status}`);
  const pubNoKey = await req('POST', '/admin/pyqs', { token: A, body: { examinationId: (await req('GET', '/catalog/examinations')).json.data[0].id, year: 2099, paperName: 'AUDIT TEST Synthetic Practice Paper (NOT a real UPPCS paper)', questionEn: '[AUDIT TEST] key check', options: [{ label: 'A', textEn: 'x' }, { label: 'B', textEn: 'y' }], publicationStatus: 'PUBLISHED' } });
  check('S42', 'Publishing a PYQ without an answer key is refused (409)', pubNoKey.status === 409, `status ${pubNoKey.status}`);
  const xss = await req('POST', '/admin/news', { token: A, body: { headlineEn: '[AUDIT TEST] <script>alert(1)</script> probe', summaryEn: 's', contentEn: 'c', sourceName: 'x', originalUrl: 'javascript:alert(1)', publishedAt: new Date().toISOString() } });
  check('S43', 'javascript: URLs are refused in article links', xss.status === 400, `status ${xss.status}`);

  // --- Transport/config hygiene
  const health = await fetch(API + '/health');
  const h = health.headers;
  check('S44', 'Security headers present (helmet): nosniff, frame protection, no x-powered-by', h.get('x-content-type-options') === 'nosniff' && !h.get('x-powered-by') && !!(h.get('x-frame-options') || h.get('content-security-policy')), `nosniff=${h.get('x-content-type-options')} xfo=${h.get('x-frame-options')} powered=${h.get('x-powered-by')}`);
  const cors = await fetch(API + '/news', { headers: { origin: 'https://evil.example' } });
  check('S45', 'CORS does not echo an untrusted origin', cors.headers.get('access-control-allow-origin') !== 'https://evil.example' && cors.headers.get('access-control-allow-origin') !== '*', `ACAO=${cors.headers.get('access-control-allow-origin')}`);
  const probesFiles = await Promise.all(['/.env', '/.git/config', '/package.json', '/api/v1/.env', '/prisma/schema.prisma'].map((u) => fetch(ORIGIN + u).then((r) => r.status)));
  check('S46', 'Config and source files are not served by the API', probesFiles.every((s) => s === 404), probesFiles.join(','));
  const refl = await req('GET', '/admin/news/not-a-uuid', { token: A });
  check('S47', 'Errors do not leak SQL, file paths or stack traces', !/prisma|\/home\/|node_modules|SELECT |at \S+ \(/i.test(refl.text) && !/prisma|node_modules/i.test(JSON.stringify(badImport.json)), refl.text.slice(0, 100));

  // --- Rate limit last (per client IP; skip with AUDIT_SKIP_RATELIMIT=1 when the route bypasses the edge, e.g. a Shell on localhost)
  if (process.env.AUDIT_SKIP_RATELIMIT) console.log('SKIP S48/S49/S49b rate-limit group (AUDIT_SKIP_RATELIMIT set)');
  else {
  let limited = 0; for (let i = 0; i < 30; i++) { const r = await req('POST', '/auth/login', { body: { email: 'rl.target@example.org', password: 'wrongwrongwrong' } }); if (r.status === 429) { limited = r.status; break; } }
  check('S48', 'Repeated failed logins for one account are rate-limited (429 after about 10 failures)', limited === 429);
  const meLimited = await req('GET', '/auth/me', { token: S });
  check('S49', 'Remediated F6: /auth/me is not throttled after the login limiter trips', meLimited.status === 200, `/auth/me after the limit = ${meLimited.status}`);
  const otherLogin = await req('POST', '/auth/login', { body: { email: cred('student').email, password: cred('student').password } });
  check('S49b', 'Remediated F6: a different account on the same IP can still sign in while one account is locked', otherLogin.status === 200, `student login = ${otherLogin.status}`);
  }

  fs.mkdirSync(path.resolve(__dirname, '../../audit-output'), { recursive: true });
  fs.writeFileSync(path.resolve(__dirname, '../../audit-output/security.json'), JSON.stringify(results, null, 1));
  console.log(`\n${results.filter((r) => r.pass).length}/${results.length} passed`);
})().catch((e) => { console.error(e); process.exit(1); });
