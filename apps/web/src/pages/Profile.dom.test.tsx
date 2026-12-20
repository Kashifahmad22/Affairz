import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { fake } from '../test/fakeApi';
import { renderPage } from '../test/renderPage';

/** B4.0 characterisation of the saved lists on Profile. Profile.tsx is not edited in B4 (decision D6); this only pins how it behaves. */
vi.mock('../lib/api', async (importActual) => { const actual = await importActual<typeof import('../lib/api')>(); return { ...actual, ...(await import('../test/fakeApi')).makeFakeApi(actual.ApiError) }; });
const { Profile } = await import('./Profile');

const progress = { totals: { attempted: 0, correct: 0, wrong: 0, skipped: 0, unscored: 0, points: 0, accuracy: 0 }, pyq: { attempted: 0, correct: 0, wrong: 0, skipped: 0, unscored: 0, points: 0, accuracy: 0 }, practice: { attempted: 0, correct: 0, wrong: 0, skipped: 0, unscored: 0, points: 0, accuracy: 0 }, repeats: 0, streak: { current: 0, best: 0, studiedToday: false }, today: '2026-12-20', days: [], bySubject: [], recent: [] };
const saved = { news: [{ currentAffairId: 'a1', currentAffair: { id: 'a1', headlineEn: 'Rail corridor approved' } }, { currentAffairId: 'a2', currentAffair: { id: 'a2', headlineEn: 'Budget gap narrows' } }], pyqs: [{ pyqQuestionId: 'p1', pyqQuestion: { id: 'p1', questionEn: 'Which article deals with the Governor?' } }] };

describe('Profile saved lists (characterisation)', () => {
  beforeEach(() => {
    fake.reset(); localStorage.clear(); localStorage.setItem('affairz_token', 'test-token');
    fake.routes = { '/bookmarks': saved, '/practice/progress': progress, '/auth/me': { id: 'u1', email: 'student@example.com', name: 'Test Student', role: 'STUDENT' } };
  });

  it('lists saved articles and saved PYQs, each linking to its page, newest first as the API returns them', async () => {
    renderPage(<Profile />, '/profile');
    await screen.findByText('Rail corridor approved');
    const articles = screen.getByRole('heading', { name: 'Saved articles' }).closest('section')!;
    expect(within(articles).getAllByRole('link').map((link) => [link.textContent, link.getAttribute('href')])).toEqual([['Rail corridor approved', '/news/a1'], ['Budget gap narrows', '/news/a2']]);
    const pyqs = screen.getByRole('heading', { name: 'Saved PYQs' }).closest('section')!;
    expect(within(pyqs).getByRole('link').getAttribute('href')).toBe('/pyqs/p1');
    expect(within(pyqs).getByRole('link').textContent).toContain('Which article deals with the Governor?');
  });

  it('shows "Nothing saved yet." in each empty list', async () => {
    fake.routes = { ...fake.routes, '/bookmarks': { news: [], pyqs: [] } };
    renderPage(<Profile />, '/profile');
    await screen.findAllByText('Nothing saved yet.');
    const articles = screen.getByRole('heading', { name: 'Saved articles' }).closest('section')!;
    expect(within(articles).getByText('Nothing saved yet.')).toBeTruthy();
    expect(within(screen.getByRole('heading', { name: 'Saved PYQs' }).closest('section')!).getByText('Nothing saved yet.')).toBeTruthy();
  });

  it('removes an article through DELETE /bookmarks/news/:id and refreshes the list', async () => {
    let remaining = saved.news.slice();
    fake.routes = { ...fake.routes, '/bookmarks': () => ({ news: remaining, pyqs: saved.pyqs }), '/bookmarks/news/a1': () => { remaining = remaining.filter((row) => row.currentAffairId !== 'a1'); return {}; } };
    renderPage(<Profile />, '/profile');
    await screen.findByText('Rail corridor approved');
    const articles = screen.getByRole('heading', { name: 'Saved articles' }).closest('section')!;
    fireEvent.click(within(articles).getAllByRole('button', { name: 'Remove' })[0]!);
    await waitFor(() => expect(fake.calls.some((c) => c.path === '/bookmarks/news/a1' && c.init?.method === 'DELETE')).toBe(true));
    await waitFor(() => expect(within(screen.getByRole('heading', { name: 'Saved articles' }).closest('section')!).queryByText('Rail corridor approved')).toBeNull());
    expect(screen.getByText('Budget gap narrows')).toBeTruthy();
  });

  it('removes a PYQ through DELETE /bookmarks/pyq/:id', async () => {
    fake.routes = { ...fake.routes, '/bookmarks/pyq/p1': {} };
    renderPage(<Profile />, '/profile');
    await screen.findByText(/Which article deals with the Governor/);
    const pyqs = screen.getByRole('heading', { name: 'Saved PYQs' }).closest('section')!;
    fireEvent.click(within(pyqs).getByRole('button', { name: 'Remove' }));
    await waitFor(() => expect(fake.calls.some((c) => c.path === '/bookmarks/pyq/p1' && c.init?.method === 'DELETE')).toBe(true));
  });

  it('asks a signed-out visitor to sign in instead of showing lists', async () => {
    localStorage.clear();
    renderPage(<Profile />, '/profile');
    expect(await screen.findByText(/Create an account or sign in to see your score, streak and saved items/)).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Saved articles' })).toBeNull();
  });

  it('falls back to the sign-in card when the saved items cannot be loaded', async () => {
    fake.routes = { ...fake.routes, '/bookmarks': () => { throw new Error('down'); } };
    renderPage(<Profile />, '/profile');
    expect(await screen.findByText(/Create an account or sign in to see your score, streak and saved items/)).toBeTruthy();
  });
});
