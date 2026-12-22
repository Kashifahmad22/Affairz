import { beforeEach, describe, expect, it, vi } from 'vitest';
import axe from 'axe-core';
import userEvent from '@testing-library/user-event';
import { screen, within } from '@testing-library/react';
import { fake, paged } from '../../test/fakeApi';
import { renderPage } from '../../test/renderPage';
import type { UserRow, UserSummary } from './usersModel';

vi.mock('../../lib/api', async (importActual) => { const actual = await importActual<typeof import('../../lib/api')>(); return { ...actual, ...(await import('../../test/fakeApi')).makeFakeApi(actual.ApiError) }; });
const { StudentsDesk } = await import('./StudentsDesk');

const row = (n: number, over: Partial<UserRow> = {}): UserRow => ({ id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`, name: `Student ${n}`, email: `s***@example.test`, emailMasked: true, role: 'STUDENT', createdAt: '2026-12-01T05:00:00.000Z', answers: { pyq: 2, currentAffairs: 1 }, bookmarks: { pyq: 1, articles: 0 }, lastAnsweredAt: '2026-12-20T05:00:00.000Z', ...over });
const tally = { attempted: 3, correct: 2, wrong: 1, skipped: 0, unscored: 0, points: 2, accuracy: 67 };
const summary = (n: number): UserSummary => ({ user: { id: row(n).id, name: `Student ${n}`, email: 'x', role: 'STUDENT', createdAt: '2026-12-01T05:00:00.000Z' }, answers: { pyq: 2, currentAffairs: 1 }, bookmarks: { pyq: 1, articles: 2 }, lastAnsweredAt: '2026-12-20T05:00:00.000Z', progress: { totals: tally, repeats: 1, pyq: tally, practice: { ...tally, attempted: 0, points: 0 }, streak: { current: 2, best: 5, studiedToday: false }, today: '2026-12-22', bySubject: [] }, truncated: false });

describe('Students desk', () => {
  beforeEach(() => {
    fake.reset();
    fake.routes = {
      '/admin/users': ({ query }: { query: URLSearchParams }) => {
        const search = query.get('q');
        if (search) return paged([row(9, { email: 'nine@example.test', emailMasked: false })], { total: 1, limit: 50, nextCursor: null });
        return query.get('cursor') ? paged([row(3)], { total: 3, limit: 2, nextCursor: null }) : paged([row(1), row(2)], { total: 3, limit: 2, nextCursor: 'next-page' });
      },
      [`/admin/users/${row(1).id}/summary`]: summary(1),
      [`/admin/students/${row(1).id}/audit`]: { user: row(1), summary: { answers: 3, counted: 2, repeats: 1, pyq: tally, practice: tally }, oldProfileShowed: { pyqMarks: 0, practicePoints: 0 }, byPaper: [], consistent: true, attempts: [] },
    };
  });

  it('lists accounts newest first with masked e-mail and the total', async () => {
    renderPage(<StudentsDesk />);
    await screen.findByText('Student 2');
    const list = screen.getByRole('list', { name: 'Accounts' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(2);
    expect(within(list).getAllByText('s***@example.test')).toHaveLength(2);
    expect(screen.getByText(/Showing 2 of 3 accounts/)).toBeTruthy();
    expect(screen.getByText(/Email addresses are hidden until you search/)).toBeTruthy();
    expect(fake.calls[0]!.path).toBe('/admin/users?q=');
  });

  it('loads the next page with the cursor, without repeating accounts', async () => {
    const user = userEvent.setup(); renderPage(<StudentsDesk />);
    await screen.findByText('Student 2');
    await user.click(await screen.findByRole('button', { name: 'Show more' }));
    await screen.findByText('Student 3');
    expect(fake.calls.some((call) => call.path === '/admin/users?q=&cursor=next-page')).toBe(true);
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
    expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull();
  });

  it('shows full e-mail only for a search', async () => {
    const user = userEvent.setup(); renderPage(<StudentsDesk />);
    await screen.findByText('Student 2');
    await user.type(screen.getByRole('searchbox'), 'nine');
    expect(await screen.findByText('nine@example.test')).toBeTruthy();
    expect(screen.queryByText(/hidden until you search/)).toBeNull();
  });

  it('shows the summary and the audit for the chosen account, with figures from the API only', async () => {
    const user = userEvent.setup(); renderPage(<StudentsDesk />);
    expect(await screen.findByText('Pick an account to see its summary and every answer.')).toBeTruthy();
    await user.click(await screen.findByRole('button', { name: /Student 1/ }));
    const box = await screen.findByRole('region', { name: 'Summary' });
    expect(within(box).getByText('2 / 5')).toBeTruthy(); // streak now / best
    expect(within(box).getByText('67%')).toBeTruthy();
    expect(within(box).getByText('Saved items').nextElementSibling?.textContent).toBe('3'); // 1 saved question + 2 saved articles
    expect(within(box).getByText('Questions counted').nextElementSibling?.textContent).toBe('3');
    expect(fake.calls.some((call) => call.path === `/admin/users/${row(1).id}/summary`)).toBe(true);
  });

  it('shows an error if the list cannot be loaded', async () => {
    fake.routes = {}; renderPage(<StudentsDesk />);
    expect(await screen.findByRole('alert', {}, { timeout: 4000 })).toBeTruthy();
  });

  it('has no serious accessibility violations', async () => {
    const { container } = renderPage(<StudentsDesk />);
    await screen.findByText('Student 2');
    const result = await axe.run(container, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } });
    expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
  });
});
