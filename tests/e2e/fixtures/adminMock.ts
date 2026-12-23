import type { Page } from '@playwright/test';

const ok = (data: unknown, meta?: unknown) => ({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data, ...(meta ? { meta } : {}) }) });

/** Return this from the `extra` answer of openMockedAdmin to make that request fail with a 500. */
export const FAIL = Symbol('fail');

/** A synthetic list of PYQs for layout checks. No real question text, no database. */
export const syntheticPyqs = (count: number) => Array.from({ length: count }, (_, i) => ({
  id: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`,
  questionEn: `Synthetic layout question number ${i}. `.repeat(5), format: 'SINGLE_CORRECT', originalLanguage: 'EN',
  verificationStatus: 'DRAFT', publicationStatus: 'DRAFT',
  options: [{ id: `a${i}`, label: 'A', textEn: 'First' }, { id: `b${i}`, label: 'B', textEn: 'Second' }], correctOptionId: `a${i}`,
  paper: { id: 'p', examinationId: 'e', year: 2020, paperName: 'Synthetic paper' },
}));

/**
 * Opens /admin as an administrator with every API answer replaced by synthetic data, so a layout can be measured with any list size without
 * touching the database. `extra` answers a path first (return undefined to fall through to the empty default).
 */
export async function openMockedAdmin(page: Page, extra: (url: string) => unknown = () => undefined, path = '/admin') {
  await page.route('**/api/v1/**', (route) => {
    const url = route.request().url();
    const custom = extra(url);
    if (custom === FAIL) return route.fulfill({ status: 500, contentType: 'application/json', body: '{"success":false,"error":{"message":"boom"}}' });
    if (custom !== undefined) return route.fulfill(ok(custom));
    if (url.includes('/auth/me')) return route.fulfill(ok({ id: 'u', email: 'admin@example.test', name: 'Admin', role: 'ADMIN' }));
    if (url.includes('/admin/audit-log')) { const cursor = new URL(url).searchParams.get('cursor'); return route.fulfill(ok(syntheticAuditLog(cursor ? 7 : 50, cursor ? 50 : 0), { limit: 50, nextCursor: cursor ? null : 'next-page' })); }
    if (url.includes('/admin/system')) return route.fulfill(ok(syntheticSystem()));
    if (url.includes('/admin/insights/overview')) return route.fulfill(ok(syntheticOverview(Number(new URL(url).searchParams.get('window')) || 30)));
    if (url.includes('/admin/insights/questions/never-attempted')) return route.fulfill(ok({ kind: 'pyq', total: 30, rows: syntheticQuestions(30, false) }, { limit: 50, nextCursor: null }));
    if (url.includes('/admin/insights/questions')) return route.fulfill(ok({ kind: 'pyq', sort: 'missed', minScored: 20, minStudents: 5, total: 31, withheldForTooFewAnswers: 4, definitions: { counted: 'Synthetic counted.', rates: 'Synthetic rates.', worthChecking: 'Synthetic worth checking.' }, rows: syntheticQuestions(30, true) }, { limit: 50, nextCursor: 'next' }));
    if (url.includes('/admin/insights/content')) return route.fulfill(ok(syntheticContent()));
    if (url.includes('/admin/insights/learning')) return route.fulfill(ok(syntheticLearning(Number(new URL(url).searchParams.get('window')) || 30)));
    if (/\/admin\/students\/[^/]+\/audit/.test(url)) return route.fulfill(ok(syntheticAudit()));
    if (/\/admin\/users\/[^/]+\/summary/.test(url)) return route.fulfill(ok(syntheticSummary()));
    if (url.includes('/admin/users')) return route.fulfill(ok(syntheticUsers(new URL(url).searchParams.get('cursor') ? 7 : 50, new URL(url).searchParams.get('cursor') ? 50 : 0), { total: 57, limit: 50, nextCursor: new URL(url).searchParams.get('cursor') ? null : 'page-2' }));
    if (url.includes('/catalog/examinations')) return route.fulfill(ok([{ id: 'e', code: 'UPPCS', name: 'UPPCS' }]));
    return route.fulfill(ok([]));
  });
  await page.addInitScript(() => localStorage.setItem('affairz_token', 'synthetic'));
  await page.goto(path);
}

const ymd = (back: number) => new Date(Date.UTC(2026, 11, 22) - back * 86_400_000).toISOString().slice(0, 10);
const counts = (published: number) => ({ total: published + 5, draft: 2, inReview: 2, published, archived: 1 });

/** A synthetic Overview answer (no real data) for layout and accessibility checks. */
export function syntheticOverview(window: number) {
  const dates = Array.from({ length: window }, (_, i) => ymd(window - 1 - i));
  return {
    asOf: '2026-12-22T10:30:00.000Z', today: '2026-12-22', timeZone: 'Asia/Kolkata', weekStartsOn: 'Monday', windowDays: window,
    registrations: { totalStudents: 120, inWindow: 14, daily: dates.map((date, i) => ({ date, count: i % 3 })) },
    answeringActive: { yesterday: 9, last7Days: 31, last30Days: 77 },
    answers: { inWindow: 512, daily: dates.map((date, i) => ({ date, pyq: (i * 3) % 7, currentAffairs: i % 4 })) },
    pipeline: { articles: counts(40), pyqs: counts(300), aiQuestionDrafts: 6 },
    reviewQueue: { pendingItems: 12, oldestBatchWithPending: { addedAt: '2026-12-19T05:00:00.000Z', fileName: 'synthetic-batch.json', itemCount: 30 } },
    lastImport: { addedAt: '2026-12-21T05:00:00.000Z', fileName: 'synthetic-latest.json', itemCount: 15, kind: 'ARTICLE' },
    editions: [{ paper: 'The Hindu', latestEditionDate: '2026-12-21', publicationStatus: 'PUBLISHED' }, { paper: 'The Indian Express', latestEditionDate: '2026-12-20', publicationStatus: 'DRAFT' }],
    editionFreshness: [{ paper: 'The Hindu', latestPublishedDate: '2026-12-21', state: 'behind', daysBehind: 1 }, { paper: 'The Indian Express', latestPublishedDate: null, state: 'none', daysBehind: null }],
    bookmarks: { savedInWindow: 8 },
    definitions: { registeredStudents: 'Accounts with the student role.', registrations: 'Accounts created each day.', answeringActive: 'Students who saved at least one answer. Not "active users".', answers: 'Answers saved by students each day.', articles: 'Articles by status.', pyqs: 'Questions by status.', aiQuestionDrafts: 'Drafts.', reviewQueue: 'Waiting items.', lastImport: 'Latest file.', editions: 'Latest editions.', bookmarks: 'Saved items.' },
    notCollected: [{ key: 'reads', label: 'Article reads and read completion', needs: 'Usage events (Phase D, needs your privacy decisions).' }, { key: 'errors', label: 'Error and slow-request rates', needs: 'A request or error log, which the app does not keep.' }],
  };
}

/** A synthetic Learning answer (no real data): one shown subject, one withheld, and every cohort state. */
export function syntheticLearning(window: number) {
  return {
    asOf: '2026-12-22T10:30:00.000Z', today: '2026-12-22', timeZone: 'Asia/Kolkata', weekStartsOn: 'Monday', windowDays: window, minGroup: 5,
    modeSplit: { pyqSolve: 40, pyqPractice: 120, currentAffairsPractice: 75 },
    distribution: { studentsAnswering: 31, buckets: [{ key: 'b1', label: '1 to 4 questions', withheld: false, students: 18 }, { key: 'b2', label: '5 to 19 questions', withheld: false, students: 9 }, { key: 'b3', label: '20 to 49 questions', withheld: true, students: null }, { key: 'b4', label: '50 or more questions', withheld: true, students: null }] },
    subjectAccuracy: [{ subject: 'Synthetic subject A', withheld: false, students: 22, scored: 140, correct: 98, wrong: 42, accuracyPercent: 70 }, { subject: 'Synthetic subject B', withheld: true, students: null, scored: null, correct: null, wrong: null, accuracyPercent: null }],
    cohorts: [{ weekStart: '2026-12-07', status: 'ok', signedUp: 12, answeredLater: 5 }, { weekStart: '2026-12-14', status: 'withheld', signedUp: null, answeredLater: null }, { weekStart: '2026-12-21', status: 'too_recent', signedUp: 8, answeredLater: null }],
    definitions: { modeSplit: 'Synthetic definition.', distribution: 'Synthetic definition.', subjectAccuracy: 'Synthetic definition.', cohorts: 'Synthetic definition: came back and answered, not app retention.' },
  };
}

export const syntheticUsers = (count: number, offset = 0) => Array.from({ length: count }, (_, k) => k + offset).map((i) => ({
  id: `00000000-0000-4000-9000-${String(i).padStart(12, '0')}`, name: `Synthetic student ${i}`, email: 's***@example.test', emailMasked: true, role: 'STUDENT', disabled: false,
  createdAt: '2026-12-01T05:00:00.000Z', answers: { pyq: i, currentAffairs: 1 }, bookmarks: { pyq: 0, articles: 0 }, lastAnsweredAt: i % 3 ? '2026-12-20T05:00:00.000Z' : null,
}));

export const syntheticSummary = () => {
  const tally = { attempted: 30, correct: 20, wrong: 8, skipped: 2, unscored: 0, points: 12.5, accuracy: 71 };
  return {
    user: { id: 'x', name: 'Synthetic student 0', email: 'synthetic@example.test', role: 'STUDENT', createdAt: '2026-12-01T05:00:00.000Z', disabledAt: null },
    answers: { pyq: 25, currentAffairs: 10 }, bookmarks: { pyq: 3, articles: 2 }, lastAnsweredAt: '2026-12-20T05:00:00.000Z',
    progress: { totals: tally, repeats: 5, pyq: tally, practice: { ...tally, attempted: 0, points: 0 }, streak: { current: 2, best: 6, studiedToday: false }, today: '2026-12-22', bySubject: [] }, truncated: false,
  };
};

export const syntheticAudit = () => {
  const tally = { attempted: 30, correct: 20, wrong: 8, skipped: 2, unscored: 0, points: 12.5, accuracy: 71 };
  return {
    user: { id: 'x', name: 'Synthetic student 0', email: 'synthetic@example.test', role: 'STUDENT', createdAt: '2026-12-01T05:00:00.000Z', answers: 35 },
    summary: { answers: 35, counted: 30, repeats: 5, pyq: tally, practice: { ...tally, attempted: 0, points: 0 } }, oldProfileShowed: { pyqMarks: 0, practicePoints: 0 },
    byPaper: [], consistent: true, attempts: [],
  };
};

const ACTIONS = ['news.update', 'news.publish', 'pyq.create', 'import.batch.approve', 'student.view', 'source.update'];
/** Synthetic audit log rows (no real people or content): `offset` continues the numbering for a second page. */
export const syntheticAuditLog = (count: number, offset = 0) => Array.from({ length: count }, (_, i) => {
  const n = offset + i; const action = ACTIONS[n % ACTIONS.length]!;
  return {
    id: `00000000-0000-4000-9000-${String(n).padStart(12, '0')}`, action, entityType: action.split('.')[0] === 'student' ? 'user' : action.split('.')[0], entityId: `0b4e9d0e-1f5f-4a50-8f0d-${String(n).padStart(12, '0')}`,
    at: new Date(Date.UTC(2026, 11, 22, 9, 0) - n * 3_600_000).toISOString(), actor: { id: 'a', name: `Synthetic editor ${n % 3}` },
    metadata: action === 'student.view' ? { view: 'summary' } : action.endsWith('.update') ? { fields: ['summaryEn', 'headlineEn'] } : action === 'import.batch.approve' ? { approved: 12, skipped: 1 } : null,
  };
});

/** A synthetic System answer. */
export const syntheticSystem = () => ({
  asOf: '2026-12-22T10:30:00.000Z', database: { ok: true, roundTripMs: 6 }, migrations: { applied: 15, latest: '20261222100000_audit_log' }, version: '0123456',
  lastImport: { at: '2026-12-21T05:00:00.000Z', kind: 'ARTICLE', items: 15 }, lastEdition: { editionDate: '2026-12-21', source: 'Synthetic paper', publicationStatus: 'PUBLISHED' },
  editionFreshness: [{ paper: 'Synthetic paper', latestPublishedDate: '2026-12-18', state: 'behind', daysBehind: 3 }],
  lastAdminChange: { at: '2026-12-22T08:00:00.000Z', action: 'news.publish' },
});

/** A synthetic Content overview for layout checks: long subject and source names, long saved-question text, small and large counts. */
export function syntheticContent() {
  const counts = (n: number) => ({ total: n, draft: 1, inReview: 2, published: n - 4, archived: 1 });
  return {
    asOf: '2026-12-22T10:30:00.000Z', today: '2026-12-22', timeZone: 'Asia/Kolkata',
    coverage: [
      { subject: 'A synthetic subject with a very long name that has to wrap on a narrow screen', topics: 12, topicsWithoutPyq: 7, livePyqs: 3, livePracticeQuestions: 0, liveArticles: 1 },
      ...Array.from({ length: 8 }, (_, i) => ({ subject: `Synthetic subject ${i}`, topics: 5, topicsWithoutPyq: i % 3, livePyqs: 10 * i, livePracticeQuestions: 4 * i, liveArticles: i })),
      { subject: 'Not tagged to a subject', topics: 0, topicsWithoutPyq: 0, livePyqs: 5, livePracticeQuestions: 0, liveArticles: 0 },
    ],
    mapping: { liveArticles: 40, articlesWithoutLink: 12, livePyqs: 120, pyqsWithoutLink: 90 },
    sourceMix: { liveArticles: 40, aiDrafted: 15, bySource: [{ name: 'A synthetic newspaper with a long name', n: 20 }, { name: 'Synthetic source two', n: 12 }, { name: 'Other (3 more)', n: 8 }], byKind: [{ name: 'NEWS', n: 30 }, { name: 'EDITORIAL', n: 10 }] },
    funnel: { articles: counts(50), pyqs: counts(130) },
    drafts: { staleAfterDays: 14, aiArticles: { total: 6, waitingAWhile: 2 }, aiQuestions: { total: 14, waitingAWhile: 5 } },
    topSaved: {
      articles: Array.from({ length: 10 }, (_, i) => ({ headline: `Synthetic saved article number ${i} with a headline long enough to wrap onto several lines`, saves: 10 - i })),
      pyqs: Array.from({ length: 10 }, (_, i) => ({ year: 2020 + (i % 4), paperName: 'Synthetic paper', questionNumber: i + 1, snippet: `Synthetic question text ${i} `.repeat(6).slice(0, 139) + '…', saves: 10 - i })),
    },
    mappingQuality: { latestRuns: [{ kind: 'LINKING', method: 'synthetic-method', ranAt: '2026-12-20T08:00:00.000Z', metrics: [{ key: 'recall_at_5', value: 0.62 }, { key: 'mean_reciprocal_rank', value: 0.41 }] }], judgments: { high: 10, medium: 5, low: 2, notRelated: 3, total: 20 } },
    definitions: { coverage: 'Synthetic coverage definition.', mapping: 'Synthetic mapping definition.', sourceMix: 'Synthetic mix definition.', funnel: 'Synthetic funnel definition.', drafts: 'Synthetic drafts definition.', topSaved: 'Synthetic saved definition.', mappingQuality: 'Synthetic quality definition.' },
    notCollected: [{ key: 'reads', label: 'Article reads', needs: 'Usage events.' }],
  };
}

/** Synthetic question-performance rows: long paper names and snippets, one too-few row, flagged rows with a wrong option named. */
export function syntheticQuestions(count: number, rated: boolean) {
  return Array.from({ length: count }, (_, i) => ({
    id: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`, year: 2020 + (i % 5), paperName: 'Synthetic general studies paper with a long name', questionNumber: i + 1, subject: 'Synthetic subject',
    snippet: `Synthetic question text number ${i} that is long enough to wrap onto several lines on a narrow screen. `.repeat(2).slice(0, 139) + '…',
    ...(rated ? (i === 3
      ? { sample: 'too_few', answersSaved: 4, students: 4, right: null, wrong: null, skipped: null, accuracyPercent: null, worthChecking: false, mostChosenWrong: null }
      : { sample: 'ok', answersSaved: 60, students: 40, right: 5 + i, wrong: 50 - i, skipped: 1, accuracyPercent: 9 + i, worthChecking: i % 2 === 0, mostChosenWrong: i % 2 === 0 ? { label: 'B', sharePercent: 85 } : null }) : {}),
  }));
}
