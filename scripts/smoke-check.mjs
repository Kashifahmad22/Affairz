#!/usr/bin/env node
// Read-only smoke check for a running Affairz API (the checks in docs/DEPLOY.md).
// Usage: node scripts/smoke-check.mjs <api-base-url, e.g. https://host/api/v1> [web-origin]
// Optional: SMOKE_STUDENT_EMAIL and SMOKE_STUDENT_PASSWORD (an existing student account) add the "student is refused" checks.
// It creates nothing and prints no secrets, tokens or e-mail addresses.
const base = (process.argv[2] ?? '').replace(/\/$/, '');
const webOrigin = process.argv[3];
if (!base) { console.error('Usage: node scripts/smoke-check.mjs <api-base-url> [web-origin]'); process.exit(2); }

const results = [];
const check = (name, ok, detail = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`); };
const call = async (path, init = {}) => {
  const res = await fetch(`${base}${path}`, { ...init, headers: { 'content-type': 'application/json', ...(init.headers ?? {}) } });
  const text = await res.text();
  let json = null; try { json = JSON.parse(text); } catch { /* not JSON */ }
  return { status: res.status, text, json, headers: res.headers };
};
const FORBIDDEN = ['correctOptionId', 'sourceText', 'structuredData', 'passwordHash', 'reviewerId'];
const leaks = (text) => FORBIDDEN.filter((word) => text.includes(`"${word}"`));

const health = await call('/health');
check('health answers ok', health.status === 200 && health.json?.data?.status === 'ok', `status ${health.status}`);
check('security headers are set', health.headers.get('x-content-type-options') === 'nosniff');

for (const path of ['/pyqs', '/news']) {
  const list = await call(path);
  check(`${path} is public and reads fine`, list.status === 200 && list.json?.success === true, `status ${list.status}`);
  check(`${path} shows no answer key, source text or private fields`, leaks(list.text).length === 0, leaks(list.text).join(', '));
}

for (const path of ['/admin/dashboard', '/admin/imports', '/admin/users', '/admin/insights/overview', '/admin/audit-log', '/admin/system']) {
  const res = await call(path);
  check(`signed-out ${path} is refused`, res.status === 401, `status ${res.status}`);
}
const badToken = await call('/admin/dashboard', { headers: { authorization: 'Bearer not-a-real-token' } });
check('a made-up token is refused', badToken.status === 401, `status ${badToken.status}`);
const evil = await call('/pyqs', { headers: { origin: 'https://not-allowed.example' } });
check('an unknown website origin is refused', evil.status === 403, `status ${evil.status}`);
if (webOrigin) {
  const ok = await call('/pyqs', { headers: { origin: webOrigin } });
  check('the website origin is allowed', ok.status === 200, `status ${ok.status}`);
}
const wrong = await call('/auth/login', { method: 'POST', body: JSON.stringify({ email: 'nobody@example.invalid', password: 'wrong-password-123' }) });
check('a wrong sign-in is refused without detail', wrong.status === 401, `status ${wrong.status}`);

const email = process.env.SMOKE_STUDENT_EMAIL; const password = process.env.SMOKE_STUDENT_PASSWORD;
if (email && password) {
  const login = await call('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
  const token = login.json?.data?.token;
  check('the student account signs in', login.status === 200 && Boolean(token), `status ${login.status}`);
  if (token) {
    const auth = { authorization: `Bearer ${token}` };
    const me = await call('/auth/me', { headers: auth });
    check('the account is a student', me.json?.data?.role === 'STUDENT', `role ${me.json?.data?.role}`);
    for (const path of ['/admin/dashboard', '/admin/students', '/admin/system']) check(`student ${path} is refused`, (await call(path, { headers: auth })).status === 403);
  }
} else console.log('SKIP  student checks (set SMOKE_STUDENT_EMAIL and SMOKE_STUDENT_PASSWORD to include them)');

const failed = results.filter((ok) => !ok).length;
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
