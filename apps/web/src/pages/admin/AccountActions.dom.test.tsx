import { beforeEach, describe, expect, it, vi } from 'vitest';
import axe from 'axe-core';
import userEvent from '@testing-library/user-event';
import { screen, waitFor } from '@testing-library/react';
import { fake, paged } from '../../test/fakeApi';
import { renderPage } from '../../test/renderPage';
import type { UserRow, UserSummary } from './usersModel';

vi.mock('../../lib/api', async (importActual) => { const actual = await importActual<typeof import('../../lib/api')>(); return { ...actual, ...(await import('../../test/fakeApi')).makeFakeApi(actual.ApiError) }; });
const { StudentsDesk } = await import('./StudentsDesk');
const { ApiError } = await import('../../lib/api');

const ME = '00000000-0000-4000-8000-0000000000aa';
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const tally = { attempted: 0, correct: 0, wrong: 0, skipped: 0, unscored: 0, points: 0, accuracy: 0 };
let disabledAt: string | null = null;
const row = (n: number, over: Partial<UserRow> = {}): UserRow => ({ id: id(n), name: `Student ${n}`, email: 's***@example.test', emailMasked: true, role: 'STUDENT', disabled: false, createdAt: '2026-12-01T05:00:00.000Z', answers: { pyq: 0, currentAffairs: 0 }, bookmarks: { pyq: 0, articles: 0 }, lastAnsweredAt: null, ...over });
const summary = (n: number): UserSummary => ({ user: { id: id(n), name: `Student ${n}`, email: 'x', role: 'STUDENT', createdAt: '2026-12-01T05:00:00.000Z', disabledAt }, answers: { pyq: 0, currentAffairs: 0 }, bookmarks: { pyq: 0, articles: 0 }, lastAnsweredAt: null, progress: { totals: tally, repeats: 0, pyq: tally, practice: tally, streak: { current: 0, best: 0, studiedToday: false }, today: '2026-12-22', bySubject: [] }, truncated: false });
const audit = (n: number) => ({ user: { ...row(n), name: `Student ${n}`, email: 'x' }, summary: { answers: 0, counted: 0, repeats: 0, pyq: tally, practice: tally }, oldProfileShowed: { pyqMarks: 0, practicePoints: 0 }, byPaper: [], consistent: true, attempts: [] });

async function open(n: number) {
  const user = userEvent.setup();
  renderPage(<StudentsDesk />);
  await user.click(await screen.findByRole('button', { name: new RegExp(`Student ${n}`) }));
  return user;
}

describe('Account access (disable and re-enable)', () => {
  beforeEach(() => {
    fake.reset(); disabledAt = null; localStorage.setItem('affairz_token', 'test-token');
    fake.routes = {
      '/auth/me': { id: ME, email: 'me@example.test', name: 'Me', role: 'ADMIN' },
      '/admin/users': ({ query }: { query: URLSearchParams }) => paged(query.get('disabled') === 'true' ? [row(2, { disabled: true })] : [row(1), row(2, { disabled: disabledAt !== null }), row(3)], { total: 3, limit: 50, nextCursor: null }),
      [`/admin/users/${id(1)}/summary`]: () => summary(1), [`/admin/users/${id(2)}/summary`]: () => summary(2), [`/admin/users/${ME}/summary`]: () => ({ ...summary(0), user: { ...summary(0).user, id: ME, name: 'Me Myself' } }),
      [`/admin/students/${id(1)}/audit`]: audit(1), [`/admin/students/${id(2)}/audit`]: audit(2), [`/admin/students/${ME}/audit`]: audit(0),
      [`/admin/users/${id(1)}/disable`]: () => { disabledAt = '2026-12-22T10:00:00.000Z'; return { id: id(1), disabledAt }; },
      [`/admin/users/${id(2)}/enable`]: () => { disabledAt = null; return { id: id(2), disabledAt: null }; },
    };
  });

  it('asks first, names what will happen, and does nothing until confirmed', async () => {
    const user = await open(1);
    await user.click(await screen.findByRole('button', { name: 'Disable this account' }));
    expect(screen.getByText('Disable Student 1?')).toBeTruthy();
    expect(screen.getByText(/signed out on their next request.*answers, saved items and progress are kept/)).toBeTruthy();
    expect(fake.calls.filter((c) => c.path.includes('/disable'))).toHaveLength(0);
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByText('Disable Student 1?')).toBeNull();
    expect(fake.calls.filter((c) => c.path.includes('/disable'))).toHaveLength(0);
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Disable this account' })));
  });

  it('disables with the chosen reason code, announces it, and refreshes the summary and list', async () => {
    const user = await open(1);
    await user.click(await screen.findByRole('button', { name: 'Disable this account' }));
    await user.selectOptions(screen.getByLabelText('Reason (optional)'), 'SPAM');
    await user.click(screen.getByRole('button', { name: 'Disable' }));
    const call = await waitFor(() => { const found = fake.calls.find((c) => c.path === `/admin/users/${id(1)}/disable`); expect(found).toBeTruthy(); return found!; });
    expect(call.init?.method).toBe('POST');
    expect(JSON.parse(String(call.init?.body))).toEqual({ reason: 'SPAM' });
    expect(await screen.findByText('Student 1 is disabled.')).toBeTruthy();
    expect(await screen.findByText((_, el) => el?.tagName === 'P' && /^Disabled since 22 Dec 2026\./.test(el.textContent ?? ''))).toBeTruthy();
    expect(await screen.findByRole('button', { name: 'Re-enable this account' })).toBeTruthy();
  });

  it('sends no reason when none is chosen', async () => {
    const user = await open(1);
    await user.click(await screen.findByRole('button', { name: 'Disable this account' }));
    await user.click(screen.getByRole('button', { name: 'Disable' }));
    const call = await waitFor(() => { const found = fake.calls.find((c) => c.path.endsWith('/disable')); expect(found).toBeTruthy(); return found!; });
    expect(JSON.parse(String(call.init?.body))).toEqual({});
  });

  it('re-enables a disabled account after confirming', async () => {
    disabledAt = '2026-12-20T10:00:00.000Z';
    const user = await open(2);
    expect(await screen.findByText(/This account cannot sign in/)).toBeTruthy();
    await user.click(await screen.findByRole('button', { name: 'Re-enable this account' }));
    expect(screen.getByText('Let Student 2 sign in again?')).toBeTruthy();
    expect(screen.queryByLabelText('Reason (optional)')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Re-enable' }));
    expect(await screen.findByText('Student 2 can sign in again.')).toBeTruthy();
    expect(await screen.findByRole('button', { name: 'Disable this account' })).toBeTruthy();
  });

  it("shows the server's words when it refuses, and keeps the confirmation open to retry or cancel", async () => {
    fake.routes[`/admin/users/${id(1)}/disable`] = () => { throw new ApiError('This is the last active administrator and cannot be disabled', undefined, 409); };
    const user = await open(1);
    await user.click(await screen.findByRole('button', { name: 'Disable this account' }));
    await user.click(screen.getByRole('button', { name: 'Disable' }));
    expect((await screen.findByRole('alert')).textContent).toContain('last active administrator');
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeTruthy();
  });

  it('offers no button for your own account', async () => {
    fake.routes['/admin/users'] = paged([row(0, { id: ME, role: 'ADMIN', name: 'Me Myself' })], { total: 1, limit: 50, nextCursor: null });
    const user = userEvent.setup();
    renderPage(<StudentsDesk />);
    await user.click(await screen.findByRole('button', { name: /Me Myself/ }));
    expect(await screen.findByText(/This is your own account/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Disable this account/ })).toBeNull();
  });

  it('marks disabled accounts in the list and can list only those', async () => {
    disabledAt = '2026-12-20T10:00:00.000Z';
    const user = userEvent.setup();
    renderPage(<StudentsDesk />);
    expect(await screen.findByText('Disabled')).toBeTruthy();
    await user.click(screen.getByLabelText('Disabled accounts only'));
    await waitFor(() => expect(fake.calls.some((c) => c.path.includes('disabled=true'))).toBe(true));
    await waitFor(() => expect(screen.queryByRole('button', { name: /Student 1/ })).toBeNull());
  });

  it('has no accessibility violations with the confirmation open', async () => {
    const user = await open(1);
    await user.click(await screen.findByRole('button', { name: 'Disable this account' }));
    const result = await axe.run(document.body, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } });
    expect(result.violations.map((v) => v.id)).toEqual([]);
  });
});
