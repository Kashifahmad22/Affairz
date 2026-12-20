import { beforeEach, describe, expect, it, vi } from 'vitest';
import axe from 'axe-core';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { fake } from '../../test/fakeApi';
import { renderPage } from '../../test/renderPage';

vi.mock('../../lib/api', async (importActual) => { const actual = await importActual<typeof import('../../lib/api')>(); return { ...actual, ...(await import('../../test/fakeApi')).makeFakeApi(actual.ApiError) }; });
vi.mock('../../lib/sound', async (importActual) => ({ ...(await importActual<typeof import('../../lib/sound')>()), playCorrect: vi.fn(), primeSound: vi.fn() }));
const { Study } = await import('../../pages/Study');
const { ApiError } = await import('../../lib/api');

const A = '3f2b8a52-1c9e-4d57-9b9b-0a3f1c2d4e5f'; const B = '4a2b8a52-1c9e-4d57-9b9b-0a3f1c2d4e5f'; const C = '5a2b8a52-1c9e-4d57-9b9b-0a3f1c2d4e5f';
const mkLists = () => ({ news: [{ currentAffairId: A, currentAffair: { id: A, headlineEn: 'Rail corridor approved' } }], pyqs: [{ pyqQuestionId: B, pyqQuestion: { id: B, questionEn: 'Which article deals with the Governor?' } }, { pyqQuestionId: C, pyqQuestion: { id: C, questionEn: 'Second saved question' } }] });
const open = () => renderPage(<Study />, '/study?tab=saved');
let lists = mkLists();

describe('Saved tab', () => {
  beforeEach(() => {
    fake.reset(); localStorage.clear(); localStorage.setItem('affairz_token', 'test-token'); lists = mkLists();
    fake.routes = { '/catalog/subjects': [], '/news/months': [], '/bookmarks': () => lists,
      [`/bookmarks/news/${A}`]: () => { lists.news = []; return {}; }, [`/bookmarks/pyq/${B}`]: () => { lists.pyqs = lists.pyqs.filter((p) => p.pyqQuestionId !== B); return {}; } };
  });
  it('lists saved articles and questions with links and counts', async () => {
    open();
    expect(await screen.findByRole('heading', { name: 'Saved articles (1)' })).toBeTruthy(); expect(screen.getByRole('heading', { name: 'Saved questions (2)' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Rail corridor approved' }).getAttribute('href')).toBe(`/news/${A}`);
    expect(screen.getByRole('link', { name: /Which article deals/ }).getAttribute('href')).toBe(`/pyqs/${B}`);
    expect(screen.queryByLabelText('Subject')).toBeNull(); expect(screen.queryByLabelText('Month')).toBeNull();
  });
  it('has no axe violations and names each Remove button after what it removes', async () => {
    const { container } = open(); await screen.findByText('Rail corridor approved');
    expect(screen.getByRole('button', { name: 'Remove saved article: Rail corridor approved' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Remove saved question: Which article deals/ })).toBeTruthy();
    expect((await axe.run(container, { rules: { 'color-contrast': { enabled: false } } })).violations.map((v) => v.id)).toEqual([]);
  });
  it('removes an item, updates the list and counts, announces it and moves focus to the section heading', async () => {
    open(); await screen.findByText('Which article deals with the Governor?');
    fireEvent.click(screen.getByRole('button', { name: /Remove saved question: Which article deals/ }));
    expect(await screen.findByRole('heading', { name: 'Saved questions (1)' })).toBeTruthy();
    expect(screen.queryByText('Which article deals with the Governor?')).toBeNull(); expect(screen.getByText('Second saved question')).toBeTruthy();
    await waitFor(() => expect(screen.getAllByRole('status').map((n) => n.textContent).join()).toContain('Removed from saved: Which article deals with the Governor?'));
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Saved questions (1)' })));
    expect(fake.calls.some((c) => c.path === `/bookmarks/pyq/${B}` && c.init?.method === 'DELETE')).toBe(true);
  });
  it('shows the empty state once the last item is removed', async () => {
    lists = { news: mkLists().news, pyqs: [] }; open();
    fireEvent.click(await screen.findByRole('button', { name: /Remove saved article/ }));
    expect(await screen.findByText(/Nothing saved yet\. Use Save on an article or a question\./)).toBeTruthy();
  });
  it('shows an alert if a removal fails and keeps the item', async () => {
    fake.routes[`/bookmarks/news/${A}`] = () => { throw new ApiError('Server error', undefined, 500); };
    open(); fireEvent.click(await screen.findByRole('button', { name: /Remove saved article/ }));
    expect((await screen.findByRole('alert')).textContent).toContain('Could not remove it');
    expect(screen.getByText('Rail corridor approved')).toBeTruthy();
  });
  it('shows loading, error with retry, and empty states', async () => {
    let fail = true; fake.routes['/bookmarks'] = () => { if (fail) throw new Error('boom'); return { news: [], pyqs: [] }; };
    open(); expect((await screen.findByRole('alert')).textContent).toContain('Could not load your saved items');
    fail = false; fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText(/Nothing saved yet/)).toBeTruthy();
  });
  it('asks a signed-out visitor to sign in and makes no request', () => {
    localStorage.clear(); open();
    expect(screen.getByText(/Sign in to see the articles and questions you saved/)).toBeTruthy();
    expect(fake.calls.filter((c) => c.path.startsWith('/bookmarks'))).toEqual([]);
    expect(within(document.body).getByRole('link', { name: 'Sign in' }).getAttribute('href')).toContain('/login');
  });
});
