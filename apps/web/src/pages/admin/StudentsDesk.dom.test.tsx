import { beforeEach, describe, expect, it, vi } from 'vitest';
import axe from 'axe-core';
import userEvent from '@testing-library/user-event';
import { screen, within } from '@testing-library/react';
import { fake, paged } from '../../test/fakeApi';
import { renderPage } from '../../test/renderPage';
import type { UserRow, UserSummary } from './usersModel';

vi.mock('../../lib/api', async (importActual) => { const actual = await importActual<typeof import('../../lib/api')>(); return { ...actual, ...(await import('../../test/fakeApi')).makeFakeApi(actual.ApiError) }; });
const { StudentsDesk } = await import('./StudentsDesk');

const row = (n: number, over: Partial<UserRow> = {}): UserRow => ({ id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`, name: `Student ${n}`, email: `s***@example.test`, emailMasked: true, role: 'STUDENT', disabled: false, createdAt: '2026-12-01T05:00:00.000Z', answers: { pyq: 2, currentAffairs: 1 }, bookmarks: { pyq: 1, articles: 0 }, lastAnsweredAt: '2026-12-20T05:00:00.000Z', ...over });
const tally = { attempted: 3, correct: 2, wrong: 1, skipped: 0, unscored: 0, points: 2, accuracy: 67 };
const summary = (n: number): UserSummary => ({ user: { id: row(n).id, name: `Student ${n}`, email: 'x', role: 'STUDENT', createdAt: '2026-12-01T05:00:00.000Z', disabledAt: null }, answers: { pyq: 2, currentAffairs: 1 }, bookmarks: { pyq: 1, articles: 2 }, lastAnsweredAt: '2026-12-20T05:00:00.000Z', progress: { totals: tally, repeats: 1, pyq: tally, practice: { ...tally, attempted: 0, points: 0 }, streak: { current: 2, best: 5, studiedToday: false }, today: '2026-12-22', bySubject: [] }, truncated: false });

describe('Students desk', () => {
  beforeEach(() => {
    fake.reset();
    fake.routes = {
      '/admin/users': ({ query }: { query: URLSearchParams }) => {
        if (query.get('q')) return paged([row(9)], { total: 1, limit: 50, nextCursor: null });
        if (query.get('role') === 'ADMIN') return paged([row(7, { role: 'ADMIN', name: 'Admin 7' })], { total: 1, limit: 50, nextCursor: null });
        if (query.get('neverAnswered') === 'true') return paged([row(5, { answers: { pyq: 0, currentAffairs: 0 }, lastAnsweredAt: null })], { total: 1, limit: 50, nextCursor: null });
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
    expect(screen.getByText(/E-mail addresses are masked here/)).toBeTruthy();
    expect(fake.calls[0]!.path).toBe('/admin/users');
  });

  it('loads the next page with the cursor, without repeating accounts', async () => {
    const user = userEvent.setup(); renderPage(<StudentsDesk />);
    await screen.findByText('Student 2');
    await user.click(await screen.findByRole('button', { name: 'Show more' }));
    await screen.findByText('Student 3');
    expect(fake.calls.some((call) => call.path === '/admin/users?cursor=next-page')).toBe(true);
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
    expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull();
  });

  it('says "1 answer" in the singular', async () => {
    fake.routes['/admin/users'] = paged([row(4, { answers: { pyq: 1, currentAffairs: 0 } })], { total: 1, limit: 50, nextCursor: null });
    renderPage(<StudentsDesk />);
    expect(await screen.findByText(/^1 answer · last answered/)).toBeTruthy();
  });

  it('searches only from 3 characters, with a hint instead of an error before that', async () => {
    const user = userEvent.setup(); renderPage(<StudentsDesk />);
    await screen.findByText('Student 2');
    const box = screen.getByRole('searchbox');
    await user.type(box, 'ni');
    expect(await screen.findByText('Type at least 3 characters to search.')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(fake.calls.some((call) => call.path.includes('q=ni'))).toBe(false); // never asked the API with 2 characters
    await user.type(box, 'n');
    expect(await screen.findByText('Student 9')).toBeTruthy();
    expect(fake.calls.some((call) => call.path === '/admin/users?q=nin')).toBe(true);
    expect(screen.getAllByText('s***@example.test').length).toBeGreaterThan(0); // still masked while searching
  });

  it('filters by role with a labelled control', async () => {
    const user = userEvent.setup(); renderPage(<StudentsDesk />);
    await screen.findByText('Student 2');
    await user.selectOptions(screen.getByLabelText('Show'), 'ADMIN');
    expect(await screen.findByText('Admin 7')).toBeTruthy();
    expect(screen.queryByText('Student 2')).toBeNull();
    expect(fake.calls.some((call) => call.path === '/admin/users?role=ADMIN')).toBe(true);
  });

  it('filters to accounts that never answered and says what that means', async () => {
    const user = userEvent.setup(); renderPage(<StudentsDesk />);
    await screen.findByText('Student 2');
    await user.click(screen.getByRole('checkbox', { name: /Never answered a question/ }));
    expect(await screen.findByText('Student 5')).toBeTruthy();
    expect(screen.getByText(/0 answers · last answered never/)).toBeTruthy();
    expect(fake.calls.some((call) => call.path === '/admin/users?neverAnswered=true')).toBe(true);
  });

  it('copies the whole account id from the summary and shows only the start of it', async () => {
    const user = userEvent.setup(); renderPage(<StudentsDesk />);
    await user.click(await screen.findByRole('button', { name: /Student 1/ }));
    const box = await screen.findByRole('region', { name: 'Summary' });
    expect(within(box).getByText('00000000…')).toBeTruthy();
    await user.click(within(box).getByRole('button', { name: 'Copy account ID' }));
    expect(await navigator.clipboard.readText()).toBe(row(1).id); // user-event's own clipboard
    expect(await within(box).findByText('Copied')).toBeTruthy();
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
