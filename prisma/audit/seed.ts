/**
 * Populates an audit environment through the real HTTP API, signed in as the audit admin / audit student. Nothing is written to the database
 * directly, so every record passes the same validation as real use. All synthetic content is labelled [AUDIT TEST] / "AUDIT TEST - ".
 *
 *   AUDIT_API_URL=http://localhost:4100/api/v1 pnpm audit:seed [--real-pyqs=file1.json,file2.json]
 *
 * --real-pyqs imports PYQ documents extracted from official UPPSC papers (kept locally, never committed) so the audit has authentic PYQs with provenance.
 */
import { readFileSync } from 'node:fs';
import { BATCH_A, BATCH_B, BATCH_C, SYNTHETIC_PYQS, opts, type AuditArticle } from './content';
import { PAPER_MARK, SOURCE_PREFIX, TAG, readCredentials } from './lib';

const API = (process.env.AUDIT_API_URL ?? 'http://localhost:4100/api/v1').replace(/\/$/, '');
type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any
async function call(token: string | null, method: string, url: string, body?: unknown, expect: number[] = [200, 201, 204]): Promise<Json> {
  const res = await fetch(`${API}${url}`, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await res.text();
  const json = text ? JSON.parse(text) : null;
  if (!expect.includes(res.status)) throw new Error(`${method} ${url} -> ${res.status} ${text.slice(0, 300)}`);
  return json?.data ?? json;
}
async function login(email: string, password: string): Promise<string> {
  const data = await call(null, 'POST', '/auth/login', { email, password });
  return data.token;
}
const log = (message: string) => console.log(`  ${message}`);

function articleDoc(source: string, items: AuditArticle[], dayOffset: number) {
  const now = new Date();
  return {
    formatVersion: 1, kind: 'ARTICLE', source: { name: source }, toolVersion: 'audit-seed',
    items: items.map((a, index) => {
      const day = new Date(now.getTime() - (dayOffset + index) * 86_400_000);
      day.setUTCHours(6, 30, 0, 0);
      return {
        headlineEn: a.headlineEn, ...(a.headlineHi ? { headlineHi: a.headlineHi } : {}), summaryEn: a.summaryEn, ...(a.summaryHi ? { summaryHi: a.summaryHi } : {}), contentEn: a.contentEn, ...(a.contentHi ? { contentHi: a.contentHi } : {}),
        importantFacts: a.importantFacts, contentKind: a.contentKind, originalUrl: `https://example.org/audit-test/${a.slug}`, publishedAt: day.toISOString(), retrievedAt: now.toISOString(),
        ...(a.caType ? { caType: a.caType } : {}), ...(a.likelyFormats ? { likelyFormats: a.likelyFormats } : {}),
        ...(a.questions.length ? { practiceQuestions: a.questions.map((x) => ({ format: x.format, questionEn: x.questionEn, options: x.options, correctLabel: x.correctLabel, explanationEn: x.explanationEn })) } : {}),
        aiDrafted: false,
      };
    }),
  };
}

async function main() {
  const creds = readCredentials();
  if (!creds.admin || !creds.student) throw new Error('Both audit credentials are needed in audit-credentials.local.md');
  console.log(`Seeding ${API}`);
  const admin = await login(creds.admin.email, creds.admin.password);
  const student = await login(creds.student.email, creds.student.password);
  const existing = await call(admin, 'GET', `/admin/news?search=${encodeURIComponent(TAG)}`);
  if ((existing?.items ?? existing ?? []).length) throw new Error('Audit articles already exist. Run "pnpm audit:reset" first for a clean re-seed.');

  const exams: Json[] = await call(admin, 'GET', '/catalog/examinations');
  const uppcs = exams.find((e) => e.code === 'UPPCS');
  if (!uppcs) throw new Error('UPPCS examination missing: run pnpm db:seed on this database first.');
  const subjects: Json[] = await call(admin, 'GET', '/catalog/subjects');
  const topics: Json[] = await call(admin, 'GET', '/catalog/topics');
  const subjectId = (name: string) => subjects.find((s) => s.nameEn === name)?.id as string;
  const topicId = (subject: string, name?: string) => topics.find((t) => t.subject.nameEn === subject && t.nameEn === name)?.id as string | undefined;

  console.log('Sources');
  const sources: Record<string, Json> = {};
  for (const spec of [
    { name: `${SOURCE_PREFIX}Daily Gazette (synthetic newspaper)`, kind: 'NEWSPAPER_EDITORIAL', homepageUrl: 'https://example.org/audit-test/gazette', language: 'EN', displayPolicy: 'SUMMARY_WITH_LINK' },
    { name: `${SOURCE_PREFIX}Government Bulletin (synthetic)`, kind: 'GOVERNMENT', homepageUrl: 'https://example.org/audit-test/bulletin', language: 'EN', displayPolicy: 'SUMMARY_WITH_LINK' },
    { name: `${SOURCE_PREFIX}Hindi Samachar (synthetic, inactive)`, kind: 'NEWS_REPORT', homepageUrl: 'https://example.org/audit-test/samachar', language: 'HI', displayPolicy: 'SUMMARY_WITH_LINK' },
  ]) { const created = await call(admin, 'POST', '/admin/sources', spec); sources[spec.name] = created; log(`source: ${spec.name}`); }
  const [gazette, bulletin, inactive] = Object.values(sources) as Json[];
  await call(admin, 'PATCH', `/admin/sources/${inactive.id}`, { active: false });
  log('one source deactivated (tests the inactive state)');

  console.log('Audit-only subject for the catalog desk');
  const auditSubject = await call(admin, 'POST', '/admin/subjects', { nameEn: `${SOURCE_PREFIX}Sample Subject`, nameHi: 'नमूना विषय', examinationIds: [uppcs.id] });
  await call(admin, 'POST', '/admin/topics', { subjectId: auditSubject.id, nameEn: 'Sample Topic', nameHi: 'नमूना उप-विषय' });

  console.log('Real PYQs (official papers, local extraction)');
  const realFiles = (process.argv.find((a) => a.startsWith('--real-pyqs='))?.split('=')[1] ?? '').split(',').filter(Boolean);
  for (const file of realFiles) {
    const doc = JSON.parse(readFileSync(file, 'utf8'));
    const staged = await call(admin, 'POST', '/admin/imports', doc);
    const approved = await call(admin, 'POST', `/admin/imports/${staged.batch.id}/approve-all`, { useSuggestions: true });
    const published = await call(admin, 'POST', `/admin/imports/${staged.batch.id}/publish-approved`);
    log(`${doc.paper.year} ${doc.paper.paperCode}: staged ${doc.items.length}, approved ${approved.approved}, published ${published.published}`);
  }
  if (!realFiles.length) log('none supplied: the audit relies on whatever official PYQs this database already holds');

  console.log('Import batch A: reviewed and published');
  const docA = articleDoc(gazette.name, BATCH_A, 1);
  const batchA = (await call(admin, 'POST', '/admin/imports', docA)).batch;
  const itemsA: Json[] = await call(admin, 'GET', `/admin/imports/${batchA.id}/items`);
  const ids: Record<string, string> = {};
  for (const [i, item] of itemsA.entries()) {
    const spec = BATCH_A[i]!;
    const tid = topicId(spec.subject, spec.topic);
    const result = await call(admin, 'POST', `/admin/imports/items/${item.id}/approve`, { subjectIds: [subjectId(spec.subject)], topicIds: tid ? [tid] : [], examinationIds: [uppcs.id] });
    ids[spec.slug] = result.recordId;
  }
  await call(admin, 'POST', `/admin/imports/${batchA.id}/publish-approved`);
  log(`${BATCH_A.length} articles approved and published with practice questions`);

  console.log('Import batch B: waiting in the review queue');
  const batchB = (await call(admin, 'POST', '/admin/imports', articleDoc(bulletin.name, BATCH_B, 8))).batch;
  const itemsB: Json[] = await call(admin, 'GET', `/admin/imports/${batchB.id}/items`);
  const first = itemsB[0]!;
  const approvedB = await call(admin, 'POST', `/admin/imports/items/${first.id}/approve`, { subjectIds: [subjectId(BATCH_B[0]!.subject)], examinationIds: [uppcs.id] });
  ids[BATCH_B[0]!.slug] = approvedB.recordId;
  log('batch B: 1 approved (draft, not yet published), 2 left PENDING');

  console.log('Import batch C: blocked and rejected items');
  const batchC = (await call(admin, 'POST', '/admin/imports', articleDoc(bulletin.name, BATCH_C, 12))).batch;
  const itemsC: Json[] = await call(admin, 'GET', `/admin/imports/${batchC.id}/items`);
  await call(admin, 'POST', `/admin/imports/items/${itemsC[1]!.id}/reject`, { note: 'Duplicate of the fuller Fundamental Duties explainer.' });
  log('batch C: 1 rejected with a note, 1 left PENDING with the placeholder summary (approval is blocked)');

  console.log('CMS-created articles in every status');
  const cms = async (spec: { slug: string; headlineEn: string; summaryEn: string; contentEn: string; subject: string; publicationStatus?: string; status?: string; hi?: boolean; days: number }) => {
    const published = new Date(Date.now() - spec.days * 86_400_000).toISOString();
    const created = await call(admin, 'POST', '/admin/news', {
      headlineEn: `${TAG} ${spec.headlineEn}`, summaryEn: spec.summaryEn, contentEn: spec.contentEn, importantFacts: ['Synthetic CMS record for audit.'], category: 'Audit',
      sourceId: gazette.id, originalUrl: `https://example.org/audit-test/${spec.slug}`, contentKind: 'EXPLAINER', publishedAt: published, status: spec.status ?? 'DRAFT', publicationStatus: spec.publicationStatus ?? 'DRAFT',
      subjectIds: [subjectId(spec.subject)], examinationIds: [uppcs.id], ...(spec.hi ? { headlineHi: `${TAG} संसदीय समितियाँ`, summaryHi: 'संसदीय समितियाँ विधायी कार्य की गहन जाँच करती हैं।', contentHi: 'संसदीय समितियाँ विधेयकों और बजट की जाँच करती हैं। लोक लेखा समिति सरकारी खर्च की जाँच करती है और इसमें लोकसभा तथा राज्यसभा के सदस्य होते हैं।' } : {}),
    });
    ids[spec.slug] = created.id;
    return created;
  };
  await cms({ slug: 'cms-draft', headlineEn: 'CMS draft: Parliamentary committees (not reviewed)', summaryEn: 'A draft explainer on committees, still being written.', contentEn: 'Draft text about parliamentary committees that no reviewer has checked yet.', subject: 'Indian Polity & Governance', days: 2 });
  await cms({ slug: 'cms-pending', headlineEn: 'CMS pending review: Public Accounts Committee', summaryEn: 'The Public Accounts Committee examines the audit reports of the Comptroller and Auditor General.', contentEn: 'The Public Accounts Committee scrutinises the appropriation accounts and the reports of the Comptroller and Auditor General. It has members from both Houses of Parliament.', subject: 'Indian Polity & Governance', status: 'PENDING_REVIEW', days: 3, hi: true });
  await cms({ slug: 'cms-rejected', headlineEn: 'CMS rejected: unsourced claim', summaryEn: 'An article a reviewer rejected because it had no verifiable source.', contentEn: 'This article was rejected during review because its main claim could not be traced to a source.', subject: 'Current Affairs', status: 'REJECTED', days: 4 });
  const live = await cms({ slug: 'cms-published', headlineEn: 'CMS published: Parliamentary committees explained', summaryEn: 'Standing committees examine bills and budgets in detail between sessions of Parliament.', contentEn: 'Parliamentary committees allow detailed scrutiny of Bills and the budget. Standing committees are permanent and are reconstituted every year, while ad hoc committees are formed for a specific purpose and are dissolved when the task is over.', subject: 'Indian Polity & Governance', days: 0, hi: true });
  await call(admin, 'POST', `/admin/news/${live.id}/publish`);
  const archived = await cms({ slug: 'cms-archived', headlineEn: 'CMS archived: superseded explainer', summaryEn: 'An older explainer that an administrator archived after a newer version replaced it.', contentEn: 'This explainer was published once and then archived, so students no longer see it.', subject: 'Geography', days: 6 });
  await call(admin, 'POST', `/admin/news/${archived.id}/publish`);
  await call(admin, 'DELETE', `/admin/news/${archived.id}`);
  log('draft, pending review, rejected, published and archived (the archive endpoint is DELETE)');

  console.log('Question drafts for the Question drafts desk');
  await call(admin, 'POST', '/admin/news/question-drafts', { kind: 'ARTICLE_QUESTIONS', items: [{ headlineEn: BATCH_A[0]!.headlineEn, practiceQuestions: [{ format: 'SINGLE_CORRECT', questionEn: 'Which Committee recommended the inclusion of Fundamental Duties?', options: opts(['Swaran Singh Committee', 'Sarkaria Commission', 'Mandal Commission', 'Punchhi Commission']), correctLabel: 'A', explanationEn: 'The Swaran Singh Committee recommended it. (Synthetic audit question: not a real exam question.)' }] }] });
  log('1 unpublished question draft (hidden from students until published)');

  console.log('Synthetic PYQ-format questions (clearly NOT real UPPCS papers)');
  const synthetic: Json[] = [];
  for (const [i, item] of SYNTHETIC_PYQS.entries()) {
    const status = i === 2 ? { verificationStatus: 'PENDING_REVIEW', publicationStatus: 'DRAFT' } : i === 3 ? { verificationStatus: 'REJECTED', publicationStatus: 'DRAFT' } : { verificationStatus: 'VERIFIED', publicationStatus: 'PUBLISHED' };
    synthetic.push(await call(admin, 'POST', '/admin/pyqs', {
      examinationId: uppcs.id, year: 2099, paperName: `${PAPER_MARK} Synthetic Practice Paper (NOT a real UPPCS paper)`, sourceDocument: 'Synthetic audit data. Not an official document.', questionNumber: item.n,
      questionEn: item.q, format: 'SINGLE_CORRECT', options: opts(item.o), correctLabel: item.a, explanationEn: 'Synthetic audit question. Do not treat as a past-paper question.', subjectId: subjectId(i === 3 ? 'Environment & Ecology' : 'Indian Polity & Governance'), ...status,
    }));
  }
  log('4 synthetic PYQ-style questions: 2 published, 1 pending review, 1 rejected (all under year 2099)');

  console.log('News to PYQ mappings and relevance judgements');
  const search = async (term: string) => (await call(admin, 'GET', `/admin/pyqs?search=${encodeURIComponent(term)}`).catch(() => [])) ?? [];
  let mappings = 0;
  const link = async (slug: string, pyq: Json, strength: 'HIGH' | 'MEDIUM' | 'LOW', note: string, label?: string) => {
    if (!ids[slug] || !pyq) return;
    await call(admin, 'POST', `/admin/news/${ids[slug]}/mappings`, { pyqQuestionId: pyq.id, examinationId: uppcs.id, relevanceStrength: strength, relevanceNote: note });
    if (label) await call(admin, 'PUT', '/admin/eval/judgments', { currentAffairId: ids[slug], pyqQuestionId: pyq.id, label, note: 'Audit judgement' });
    mappings += 1;
  };
  await link('fundamental-duties', synthetic[0], 'HIGH', 'Synthetic question tests Article 51A directly.', 'HIGH');
  await link('basic-structure', synthetic[1], 'MEDIUM', 'Preamble and basic structure are closely related topics.', 'MEDIUM');
  await link('quit-india', synthetic[2] && synthetic[0], 'LOW', 'Weak topical link used to test a LOW relevance judgement.', 'LOW');
  await link('ramsar', synthetic[3], 'MEDIUM', 'Linked to a rejected synthetic question.', 'NOT_RELATED');
  for (const [slug, term, note] of [['fundamental-duties', 'Fundamental Duties', 'Official PYQ on the same constitutional provision.'], ['basic-structure', 'Constitution', 'Official PYQ on constitutional amendment.'], ['mpc-repo-rate', 'Reserve Bank', 'Official PYQ on the RBI.'], ['ramsar', 'wetland', 'Official PYQ on wetlands.'], ['chandrayaan-3', 'Chandrayaan', 'Official PYQ on a lunar mission.'], ['quit-india', 'Quit India', 'Official PYQ on the 1942 movement.']] as const) {
    const found = (await search(term)).find((p: Json) => p.publicationStatus === 'PUBLISHED' && !String(p.paper?.paperName).includes(PAPER_MARK));
    if (found) await link(slug, found, 'HIGH', note, 'HIGH');
  }
  log(`${mappings} mappings written (judgements recorded alongside)`);
  await call(admin, 'POST', '/admin/eval/runs', { kind: 'LINKING', method: `${TAG} synthetic evaluation run`, params: { note: 'synthetic' }, datasetSummary: { articles: BATCH_A.length, note: 'synthetic audit data' }, metrics: { articles_evaluated: BATCH_A.length, recallAt3: 0.5, note: 'not a real measurement' }, misses: [{ note: 'Synthetic miss for the evaluation desk' }] });
  log('1 evaluation run');

  console.log('Student activity (as the audit student)');
  const session: Json = await call(student, 'GET', '/practice/session?count=16');
  let attempts = 0;
  for (const [i, question] of ((session?.questions ?? []) as Json[]).entries()) {
    const options: Json[] = question.options ?? [];
    if (!options.length || attempts >= 14) continue;
    const pick = options[i % options.length];
    if (question.kind === 'CA') await call(student, 'POST', '/practice/ca-attempts', { questionId: question.id, label: pick.label }, [201]);
    else await call(student, 'POST', '/practice/attempts', { pyqQuestionId: question.id, selectedOptionId: pick.id, mode: i % 2 ? 'PYQ' : 'PRACTICE' }, [201]);
    attempts += 1;
  }
  const feed: Json[] = (await call(student, 'GET', '/news?pageSize=30')) ?? [];
  const mine = feed.filter((n: Json) => String(n.headlineEn).startsWith(TAG));
  for (const article of mine.slice(0, 3)) await call(student, 'POST', '/bookmarks', { type: 'news', id: article.id }, [200, 201]);
  const pyqList: Json[] = (await call(student, 'GET', '/pyqs?pageSize=6')) ?? [];
  for (const p of pyqList.slice(0, 3)) await call(student, 'POST', '/bookmarks', { type: 'pyq', id: p.id }, [200, 201]);
  log(`${attempts} attempts and bookmarks saved for the student`);
  console.log('Done.');
}
main().catch((error) => { console.error('Seed failed:', error instanceof Error ? error.message : error); process.exitCode = 1; });
