/**
 * Audit-only daily editions (finding F15). Imports ONE synthetic edition for each newspaper through the real admin API so the edition browser,
 * the daily brief page and the "reveal answers" workflow can be exercised. Everything is labelled [AUDIT TEST]; the edition label says it is not
 * a real newspaper edition; the date (2099-01-05) can never be a real edition; no newspaper text is used (evergreen facts in our own words).
 *
 *   AUDIT_API_URL=http://localhost:4100/api/v1 pnpm audit:seed:editions
 */
import { readCredentials, TAG } from './lib';

const API = (process.env.AUDIT_API_URL ?? 'http://localhost:4100/api/v1').replace(/\/$/, '');
const DATE = '2099-01-05';
type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any
async function call(token: string | null, method: string, url: string, body?: unknown): Promise<Json> {
  const res = await fetch(`${API}${url}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const json: Json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${method} ${url} -> ${res.status} ${JSON.stringify(json).slice(0, 300)}`);
  return json.data ?? json;
}
const NOTE = '(Synthetic audit question: not a real exam question.)';
const q = (questionEn: string, answers: string[], correctLabel: string, explanationEn: string) => ({ format: 'SINGLE_CORRECT', questionEn, options: answers.map((textEn, i) => ({ label: 'ABCD'[i]!, textEn })), correctLabel, explanationEn: `${explanationEn} ${NOTE}` });

function doc(paper: string, label: string, items: { slug: string; headline: string; summary: string; content: string; facts: string[]; kind: string; page: number; question: ReturnType<typeof q> }[]) {
  const publishedAt = `${DATE}T06:30:00.000Z`;
  return {
    formatVersion: 1, kind: 'ARTICLE', source: { name: paper }, toolVersion: 'audit-seed-editions',
    items: items.map((a) => ({
      headlineEn: `${TAG} ${a.headline}`, summaryEn: a.summary, contentEn: `${a.content}\n\nSource: ${label}, p. ${a.page}.`, importantFacts: a.facts, contentKind: a.kind,
      originalUrl: `https://example.org/audit-test/edition/${a.slug}`, publishedAt, retrievedAt: publishedAt, practiceQuestions: [a.question], aiDrafted: false,
    })),
    edition: {
      date: DATE, editionLabel: `${TAG} Synthetic edition. Not a real ${paper} edition.`,
      snapshot: items.slice(0, 3).map((a) => ({ line: a.summary, paper: 'GS-I / GS-II', headline: `${TAG} ${a.headline}` })),
      staticLinks: [{ topic: 'Constitutional basics', headline: `${TAG} ${items[0]!.headline}`, staticConcepts: ['Part IVA of the Constitution', 'Article 51A'], pyqAngle: 'Likely framing: statements on which body or amendment added the provision.' }],
      examTraps: [{ trap: 'Fundamental Duties are enforceable by writ petition.', correct: 'They are non-justiciable; courts cannot enforce them directly.' }],
      mains: [{ marks: 8, words: 125, paper: 'GS-II', questionEn: 'Examine why Fundamental Duties are included in the Constitution although they are not directly enforceable.', modelStructure: { introduction: 'State that Part IVA was added by the 42nd Amendment, 1976.', corePoints: ['They remind citizens that rights come with obligations.', 'Courts use them to interpret laws and test the reasonableness of restrictions.', 'They are not enforceable by a writ on their own.'], upContextAndData: 'Cite one state-level programme that promotes civic duties, if verified by the reviewer.', conclusion: 'Duties complement rights and strengthen constitutional culture.' } }],
      recall: {
        fillBlanks: [{ statement: 'Fundamental Duties are contained in Part ____ of the Constitution.', answer: 'IVA' }],
        matchPairs: [{ left: 'Fundamental Duties', right: '42nd Amendment, 1976' }, { left: 'Right to Education as a Fundamental Right', right: '86th Amendment, 2002' }, { left: 'Panchayati Raj', right: '73rd Amendment, 1992' }],
      },
    },
  };
}

async function main() {
  const creds = readCredentials();
  if (!creds.admin) throw new Error('Audit admin credentials are needed in audit-credentials.local.md');
  const { token } = await call(null, 'POST', '/auth/login', { email: creds.admin.email, password: creds.admin.password });
  const base = (paper: string) => [
    { slug: `${paper}-duties`, headline: 'Fundamental Duties explained in plain words', summary: 'Part IVA lists duties of citizens; they were added in 1976 and courts cannot enforce them directly.', content: 'Fundamental Duties sit in Article 51A of Part IVA, added by the 42nd Amendment Act, 1976. They are moral obligations, and courts treat them as a guide when reading laws.', facts: ['Part IVA, Article 51A', '42nd Amendment Act, 1976', 'Non-justiciable'], kind: 'EXPLAINER', page: 6, question: q('Fundamental Duties were added to the Constitution by which Amendment?', ['42nd', '44th', '73rd', '86th'], 'A', 'The 42nd Amendment Act, 1976 added Part IVA.') },
    { slug: `${paper}-ramsar`, headline: 'What a Ramsar site is', summary: 'A Ramsar site is a wetland of international importance listed under a 1971 convention.', content: 'The Ramsar Convention was signed in 1971 at Ramsar, Iran. Countries list wetlands of international importance and promise their wise use.', facts: ['Convention signed in 1971 at Ramsar, Iran'], kind: 'EXPLAINER', page: 9, question: q('The Ramsar Convention deals with the conservation of:', ['Wetlands', 'Tropical forests', 'Migratory birds only', 'Glaciers'], 'A', 'It protects wetlands of international importance.') },
    { slug: `${paper}-repo`, headline: 'Repo rate and the policy committee', summary: 'The repo rate is the rate at which the central bank lends to banks; a six-member committee sets it.', content: 'The Monetary Policy Committee has six members, three from the Reserve Bank and three external, and decides the policy repo rate to meet the inflation target.', facts: ['Six-member MPC', 'Inflation target 4% with a band of plus or minus 2%'], kind: 'EXPLAINER', page: 12, question: q('How many members does the Monetary Policy Committee have?', ['Four', 'Five', 'Six', 'Seven'], 'C', 'Six: three from the RBI and three external members.') },
  ];
  const batches: [string, string][] = [['The Hindu', 'The Hindu (synthetic audit edition)'], ['The Indian Express', 'The Indian Express (synthetic audit edition)']];
  for (const [paper, label] of batches) {
    const staged = await call(token, 'POST', '/admin/imports', doc(paper, label, base(paper.toLowerCase().replace(/ /g, '-'))));
    const items: Json[] = await call(token, 'GET', `/admin/imports/${staged.batch.id}/items`);
    const subjects: Json[] = await call(token, 'GET', '/catalog/subjects');
    const polity = subjects.find((s) => /polity/i.test(s.nameEn))?.id;
    for (const item of items) await call(token, 'POST', `/admin/imports/items/${item.id}/approve`, { subjectIds: polity ? [polity] : [], topicIds: [], examinationIds: [] });
    const published = await call(token, 'POST', `/admin/imports/${staged.batch.id}/publish-approved`);
    console.log(`  ${paper}: ${items.length} articles approved, published ${published.published}; edition ${DATE}`);
  }
}
main().catch((error) => { console.error(error instanceof Error ? error.message : error); process.exit(1); });
