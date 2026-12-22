import type { Page } from '@playwright/test';

const ok = (data: unknown, meta?: unknown) => ({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data, ...(meta ? { meta } : {}) }) });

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
export async function openMockedAdmin(page: Page, extra: (url: string) => unknown | undefined = () => undefined, path = '/admin') {
  await page.route('**/api/v1/**', (route) => {
    const url = route.request().url();
    const custom = extra(url);
    if (custom !== undefined) return route.fulfill(ok(custom));
    if (url.includes('/auth/me')) return route.fulfill(ok({ id: 'u', email: 'admin@example.test', name: 'Admin', role: 'ADMIN' }));
    if (url.includes('/catalog/examinations')) return route.fulfill(ok([{ id: 'e', code: 'UPPCS', name: 'UPPCS' }]));
    return route.fulfill(ok([]));
  });
  await page.addInitScript(() => localStorage.setItem('affairz_token', 'synthetic'));
  await page.goto(path);
}
