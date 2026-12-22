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
    if (url.includes('/admin/insights/overview')) return route.fulfill(ok(syntheticOverview(Number(new URL(url).searchParams.get('window')) || 30)));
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
    bookmarks: { savedInWindow: 8 },
    definitions: { registeredStudents: 'Accounts with the student role.', registrations: 'Accounts created each day.', answeringActive: 'Students who saved at least one answer. Not "active users".', answers: 'Answers saved by students each day.', articles: 'Articles by status.', pyqs: 'Questions by status.', aiQuestionDrafts: 'Drafts.', reviewQueue: 'Waiting items.', lastImport: 'Latest file.', editions: 'Latest editions.', bookmarks: 'Saved items.' },
    notCollected: [{ key: 'reads', label: 'Article reads and read completion', needs: 'Usage events (Phase D, needs your privacy decisions).' }, { key: 'errors', label: 'Error and slow-request rates', needs: 'A request or error log, which the app does not keep.' }],
  };
}
