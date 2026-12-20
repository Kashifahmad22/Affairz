import { beforeEach, describe, expect, it, vi } from 'vitest';
import axe from 'axe-core';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { fake } from '../../test/fakeApi';
import { renderPage } from '../../test/renderPage';

vi.mock('../../lib/api', async (importActual) => { const actual = await importActual<typeof import('../../lib/api')>(); return { ...actual, ...(await import('../../test/fakeApi')).makeFakeApi(actual.ApiError) }; });
vi.mock('../../lib/sound', async (importActual) => ({ ...(await importActual<typeof import('../../lib/sound')>()), playCorrect: vi.fn(), primeSound: vi.fn() }));
const { Study } = await import('../../pages/Study');

const opts = [{ id: 'o1', label: 'A', textEn: 'Alpha' }, { id: 'o2', label: 'B', textEn: 'Beta' }];
const mk = (id: string, kind: 'PYQ' | 'CA', outcome: 'wrong' | 'skipped', at: string) => ({ kind, outcome, lastAttemptAt: at, wrongCount: outcome === 'wrong' ? 2 : 0, attemptCount: 3, question: { id, kind, format: 'SINGLE_CORRECT', questionEn: `Question ${id}`, options: opts, subject: 'Polity', paper: { answerKeyKind: 'OFFICIAL' }, ...(kind === 'CA' ? { article: { id: 'art1', headlineEn: 'Rail corridor approved' } } : {}) } });
const page = (items: unknown[], extra = {}) => ({ total: items.length, items, nextCursor: null, truncated: false, ...extra });
const base = [mk('p1', 'PYQ', 'wrong', '2026-12-10T00:00:00.000Z'), mk('c1', 'CA', 'skipped', '2026-12-09T00:00:00.000Z')];
const open = (path = '/study?tab=mistakes') => renderPage(<Study />, path);
const FORBIDDEN = /correctOptionId|correctLabel|explanation|sourceText|structuredData|reviewer/;

describe('My mistakes tab', () => {
  beforeEach(() => {
    fake.reset(); localStorage.clear(); localStorage.setItem('affairz_token', 'test-token');
    fake.routes = { '/catalog/subjects': [{ id: '3f2b8a52-1c9e-4d57-9b9b-0a3f1c2d4e5f', nameEn: 'Polity' }], '/news/months': [], '/practice/mistakes': page(base) };
  });

  it('lists open mistakes with how they went wrong and a link to the article', async () => {
    open();
    expect(await screen.findByText('Question p1')).toBeTruthy();
    expect(screen.getByText(/2 to revise/)).toBeTruthy();
    const rows = screen.getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    expect(within(rows[0]!).getByText(/Past question, Polity · Answered wrong on/)).toBeTruthy();
    expect(within(rows[1]!).getByText(/Current affairs, Polity · Skipped on/)).toBeTruthy();
    expect(within(rows[1]!).getByRole('link', { name: /Rail corridor approved/ }).getAttribute('href')).toBe('/news/art1');
    expect(screen.queryByRole('tab', { name: 'My mistakes' })?.getAttribute('aria-selected')).toBe('true');
  });
  it('never shows an answer, explanation or internal field, and has no axe violations', async () => {
    const { container } = open(); await screen.findByText('Question p1');
    expect(container.textContent).not.toMatch(FORBIDDEN);
    expect(container.innerHTML).not.toMatch(FORBIDDEN);
    const result = await axe.run(container, { rules: { 'color-contrast': { enabled: false } } });
    expect(result.violations.map((v) => v.id)).toEqual([]);
  });
  it('sends the filters (kept in the URL) to the server', async () => {
    open(); await screen.findByText('Question p1');
    fireEvent.change(screen.getByLabelText('Question type'), { target: { value: 'CA' } });
    fireEvent.change(screen.getByLabelText('What went wrong'), { target: { value: 'skipped' } });
    await waitFor(() => expect(fake.calls[fake.calls.length - 1]!.path).toContain('kind=CA&outcome=skipped'));
    fireEvent.change(screen.getByLabelText('Subject'), { target: { value: '3f2b8a52-1c9e-4d57-9b9b-0a3f1c2d4e5f' } });
    await waitFor(() => expect(fake.calls[fake.calls.length - 1]!.path).toContain('subjectId=3f2b8a52-1c9e-4d57-9b9b-0a3f1c2d4e5f'));
  });
  it('shows the signed-out card and makes no request', () => {
    localStorage.clear(); open();
    expect(screen.getByText(/Sign in to see the questions you got wrong/)).toBeTruthy();
    expect(fake.calls.filter((c) => c.path.startsWith('/practice/mistakes'))).toEqual([]);
  });
  it('shows an empty state with a link to practice', async () => {
    fake.routes['/practice/mistakes'] = page([]); open();
    expect(await screen.findByText(/No mistakes to revise/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Start practice' }).getAttribute('href')).toBe('/practice');
  });
  it('shows an alert with a working retry when loading fails', async () => {
    let fail = true; fake.routes['/practice/mistakes'] = () => { if (fail) throw new Error('boom'); return page(base); }; open();
    expect((await screen.findByRole('alert')).textContent).toContain('Could not load your mistakes');
    fail = false; fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Question p1')).toBeTruthy();
  });
  it('says so when the history was cut short', async () => {
    fake.routes['/practice/mistakes'] = page(base, { truncated: true }); open();
    expect((await screen.findByRole('note')).textContent).toContain('very old mistakes may not be listed');
  });
  it('loads more with the cursor', async () => {
    fake.routes['/practice/mistakes'] = ({ query }: { query: URLSearchParams }) => (query.get('cursor') ? page([mk('p9', 'PYQ', 'wrong', '2026-12-01T00:00:00.000Z')], { total: 3 }) : page(base, { total: 3, nextCursor: 'next' }));
    open(); await screen.findByText('Question p1');
    fireEvent.click(screen.getByRole('button', { name: 'Show more' }));
    expect(await screen.findByText('Question p9')).toBeTruthy();
    expect(fake.calls[fake.calls.length - 1]!.path).toContain('cursor=next');
  });

  describe('revising', () => {
    const answerRoutes = () => { fake.routes['/practice/check'] = ({ init }: { init?: RequestInit }) => (JSON.parse(String(init?.body)).selectedOptionId === 'o2' ? { isCorrect: true, outcome: 'correct', points: 0, correctOptionId: 'o2' } : { isCorrect: false, outcome: 'wrong', points: 0, correctOptionId: 'o2' }); fake.routes['/practice/ca-check'] = () => ({ isCorrect: false, outcome: 'wrong', points: 0, correctOptionId: 'B' }); };
    it('asks the first ten again without saving anything, clears a right answer on this device and says so', async () => {
      const many = Array.from({ length: 12 }, (_, i) => mk(`p${i}`, 'PYQ', 'wrong', `2026-12-${String(20 - i).padStart(2, '0')}T00:00:00.000Z`));
      fake.routes['/practice/mistakes'] = page(many); answerRoutes(); open(); await screen.findByText('Question p0');
      fireEvent.click(screen.getByRole('button', { name: 'Revise these (10)' }));
      expect(await screen.findByText('Review 1 of 10')).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: /Beta/ }));
      await screen.findByText(/Next question/);
      fireEvent.click(screen.getByRole('button', { name: 'Stop reviewing' }));
      expect(await screen.findByText(/You cleared 1 of 10\. Cleared items are remembered on this device\./)).toBeTruthy();
      expect(screen.queryByText('Question p0')).toBeNull();
      expect(screen.getByText('Question p1')).toBeTruthy();
      expect(JSON.parse(localStorage.getItem('affairz_revised_mistakes')!)).toHaveProperty('PYQ:p0');
      expect(fake.calls.filter((c) => /attempts/.test(c.path))).toEqual([]);
      expect(fake.calls.filter((c) => /\/practice\/(check|ca-check)/.test(c.path)).length).toBe(1);
      await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: /Revise these/ })));
    });
    it('keeps a wrong answer in the list', async () => {
      answerRoutes(); open(); await screen.findByText('Question p1');
      fireEvent.click(screen.getByRole('button', { name: 'Revise these (2)' }));
      await screen.findByText('Review 1 of 2'); fireEvent.click(screen.getByRole('button', { name: /Alpha/ }));
      await screen.findByText(/Next question/); fireEvent.click(screen.getByRole('button', { name: 'Stop reviewing' }));
      expect(await screen.findByText(/You cleared 0 of 2/)).toBeTruthy();
      expect(screen.getByText('Question p1')).toBeTruthy(); expect(localStorage.getItem('affairz_revised_mistakes')).toBeNull();
    });
    it('hides an item cleared earlier on this device, but not one with a newer saved attempt', async () => {
      localStorage.setItem('affairz_revised_mistakes', JSON.stringify({ 'PYQ:p1': '2026-12-11T00:00:00.000Z', 'CA:c1': '2026-12-08T00:00:00.000Z' }));
      open(); await screen.findByText('Question c1');
      expect(screen.queryByText('Question p1')).toBeNull(); expect(screen.getByText('Question c1')).toBeTruthy();
    });
  });
});
