import { beforeEach, describe, expect, it, vi } from 'vitest';
import axe from 'axe-core';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { fake } from '../../test/fakeApi';
import { renderPage } from '../../test/renderPage';

vi.mock('../../lib/api', async (importActual) => { const actual = await importActual<typeof import('../../lib/api')>(); return { ...actual, ...(await import('../../test/fakeApi')).makeFakeApi(actual.ApiError) }; });
vi.mock('../../lib/sound', async (importActual) => ({ ...(await importActual<typeof import('../../lib/sound')>()), playCorrect: vi.fn(), primeSound: vi.fn() }));
const { Study } = await import('../../pages/Study');

const item = (id: string, at: string) => ({ kind: 'PYQ', outcome: 'wrong', lastAttemptAt: at, wrongCount: 1, attemptCount: 1, question: { id, kind: 'PYQ', questionEn: `Q ${id}`, options: [], format: 'SINGLE_CORRECT', subject: null, paper: {} } });
const lists = { news: [{ currentAffairId: 'a', currentAffair: { id: 'a', headlineEn: 'A' } }], pyqs: [{ pyqQuestionId: 'b', pyqQuestion: { id: 'b', questionEn: 'B' } }, { pyqQuestionId: 'c', pyqQuestion: { id: 'c', questionEn: 'C' } }] };
const overview = () => screen.queryByRole('region', { name: 'Your revision' });
const open = (path = '/study') => renderPage(<Study />, path);

describe('Revision overview', () => {
  beforeEach(() => {
    fake.reset(); localStorage.clear(); localStorage.setItem('affairz_token', 'test-token');
    fake.routes = { '/news/study': [], '/catalog/subjects': [], '/news/months': [], '/practice/mistakes': { total: 2, items: [item('p1', '2026-12-10T00:00:00.000Z'), item('p2', '2026-12-09T00:00:00.000Z')], nextCursor: null, truncated: false }, '/bookmarks': lists };
  });
  it('shows the three counts with links to where they are managed', async () => {
    localStorage.setItem('affairz_saved_facts', JSON.stringify([{ articleId: 'x', index: 0, headline: 'h', subject: 's', text: 't', savedAt: '2026-12-01T00:00:00Z' }]));
    open(); const box = await screen.findByRole('region', { name: 'Your revision' });
    expect(await within(box).findByText('2')).toBeTruthy();
    await waitFor(() => expect(box.textContent).toContain('3'));
    expect(box.textContent).toContain('mistakes to revise'); expect(box.textContent).toContain('1 saved article, 2 saved questions'); expect(box.textContent).toContain('1 fact in revision');
    expect(within(box).getAllByRole('link').map((l) => l.getAttribute('href'))).toEqual(['/study?tab=mistakes', '/study?tab=saved', '/study']);
  });
  it('leaves out mistakes cleared on this device when all of them fit on one page', async () => {
    localStorage.setItem('affairz_revised_mistakes', JSON.stringify({ 'PYQ:p1': '2026-12-11T00:00:00.000Z' }));
    open(); await waitFor(() => expect(overview()?.textContent).toContain('1 mistake to revise'));
  });
  it('shows the server total when there are more pages than one', async () => {
    fake.routes['/practice/mistakes'] = { total: 73, items: [item('p1', '2026-12-10T00:00:00.000Z')], nextCursor: 'next', truncated: false };
    open(); await waitFor(() => expect(overview()?.textContent).toContain('73 mistakes to revise'));
  });
  it('never invents a count: a failed request leaves that tile out', async () => {
    fake.routes['/practice/mistakes'] = () => { throw new Error('boom'); }; fake.routes['/bookmarks'] = () => { throw new Error('boom'); };
    open(); const box = await screen.findByRole('region', { name: 'Your revision' });
    await waitFor(() => expect(fake.calls.some((c) => c.path === '/bookmarks')).toBe(true));
    expect(box.textContent).not.toMatch(/mistake|saved article/); expect(box.textContent).toContain('0 facts in revision');
  });
  it('is hidden for a visitor, with no requests', () => { localStorage.clear(); open(); expect(overview()).toBeNull(); expect(fake.calls.filter((c) => /mistakes|bookmarks/.test(c.path))).toEqual([]); });
  it('has no axe violations and re-reads the device stores when the tab changes', async () => {
    const { container } = open(); await screen.findByRole('region', { name: 'Your revision' });
    expect((await axe.run(container, { rules: { 'color-contrast': { enabled: false } } })).violations.map((v) => v.id)).toEqual([]);
    localStorage.setItem('affairz_saved_facts', JSON.stringify([{ articleId: 'x', index: 0, headline: 'h', subject: 's', text: 't', savedAt: 'z' }, { articleId: 'y', index: 0, headline: 'h', subject: 's', text: 't', savedAt: 'z' }]));
    fireEvent.click(screen.getByRole('tab', { name: 'Quiz' })); await waitFor(() => expect(overview()?.textContent).toContain('2 facts in revision'));
  });
});
