import { beforeEach, describe, expect, it, vi } from 'vitest';
import axe from 'axe-core';
import { screen, waitFor, within } from '@testing-library/react';
import { fake } from '../test/fakeApi';
import { renderPage } from '../test/renderPage';

vi.mock('../lib/api', async (importActual) => { const actual = await importActual<typeof import('../lib/api')>(); return { ...actual, ...(await import('../test/fakeApi')).makeFakeApi(actual.ApiError) }; });
const { Dashboard } = await import('./Dashboard');

const pyq = (id: string, extra: Record<string, unknown> = {}) => ({ id, questionEn: `Question text ${id}`, paper: { year: 2023, paperName: 'GS Paper I' }, ...extra });
const questions = [
  pyq('q1', { format: 'MULTIPLE_STATEMENTS', currentAffairsLevel: 2, currentAffairsType: 'SCHEME_OR_POLICY' }),
  pyq('q2', { format: 'SINGLE_CORRECT', currentAffairsLevel: 1, currentAffairsType: null }),
  pyq('q3', { format: 'DESCRIPTIVE', currentAffairsLevel: 0 }),
];
const pattern = { questions: 100, currentAffairs: 40, byType: { SPORTS: 4, SCHEME_OR_POLICY: 20, LAW_OR_BODY: 10, AWARD_OR_HONOUR: 6 }, byFormat: { SINGLE_CORRECT: 25, MULTIPLE_STATEMENTS: 10, CHRONOLOGY: 5 } };
const progress = { totals: {}, today: '2026-12-20', streak: { current: 3, best: 5, studiedToday: true }, days: [{ date: '2026-12-20', answered: 7, correct: 5 }], bySubject: [], recent: [] };

function routes(overrides: Record<string, unknown> = {}) {
  fake.routes = {
    '/pyqs/pattern': pattern, '/pyqs': questions, '/news/editions': [{ paper: 'the-hindu', paperName: 'The Hindu', date: '2026-12-19', editionLabel: 'Delhi' }],
    '/news': [], '/news/months': [], '/news/days': [], '/catalog/subjects': [], '/practice/progress': progress, '/auth/me': { id: 'u', email: 'a@b.c', name: 'Asha Rao', role: 'STUDENT' }, ...overrides,
  };
}

describe('Dashboard (current behaviour, pinned before the Today redesign)', () => {
  beforeEach(() => { fake.reset(); localStorage.clear(); routes(); });

  it('greets a visitor and offers the two hero actions, with no streak', async () => {
    renderPage(<Dashboard language="en" />);
    expect(screen.getByRole('heading', { level: 1 })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Explore current affairs' }).getAttribute('href')).toBe('/news');
    expect(screen.getByRole('link', { name: 'How it is asked' }).getAttribute('href')).toBe('/patterns');
    expect(screen.queryByText(/day streak/)).toBeNull();
    expect(fake.calls.some((call) => call.path.startsWith('/practice/progress'))).toBe(false);
  });

  it('shows the name, streak and answered-today count to a signed-in student', async () => {
    localStorage.setItem('affairz_token', 'test-token');
    renderPage(<Dashboard language="en" />);
    expect(await screen.findByText(/3-day streak · 7 answered today/)).toBeTruthy();
    expect(await screen.findByText(/, Asha$/)).toBeTruthy();
  });

  it('adds one explained next step right after the hero (B1)', async () => {
    renderPage(<Dashboard language="en" />);
    const step = await screen.findByRole('region', { name: 'Read the latest edition' });
    const hero = screen.getByRole('heading', { level: 1 }).closest('section')!;
    expect(hero.nextElementSibling).toBe(step);
    expect(within(step).getByRole('link').getAttribute('href')).toBe('/news/edition/the-hindu/2026-12-19');
    expect(screen.getByRole('link', { name: 'Explore current affairs' }).getAttribute('href')).toBe('/news');
    expect(document.querySelectorAll('.btn-primary')).toHaveLength(1);
  });

  it('links to the three study areas', () => {
    renderPage(<Dashboard language="en" />);
    const ways = within(screen.getByRole('region', { name: 'Ways to study' }));
    expect(ways.getByRole('link', { name: /Practice/ }).getAttribute('href')).toBe('/practice');
    expect(ways.getByRole('link', { name: /Study/ }).getAttribute('href')).toBe('/study');
    expect(ways.getByRole('link', { name: /Patterns/ }).getAttribute('href')).toBe('/patterns');
  });

  it('lists the latest daily editions', async () => {
    renderPage(<Dashboard language="en" />);
    const editions = within(await screen.findByRole('region', { name: 'Latest daily editions' }));
    expect(editions.getByRole('link', { name: /The Hindu/ }).getAttribute('href')).toBe('/news?source=the-hindu&month=2026-12&date=2026-12-19');
  });

  it('summarises how current affairs is asked, with the three top kinds and styles', async () => {
    renderPage(<Dashboard language="en" />);
    expect(await screen.findByText('40%')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Schemes and policies · 50%' }).getAttribute('href')).toBe('/pyqs?currentAffairs=true&caType=SCHEME_OR_POLICY');
    expect(screen.getByRole('link', { name: 'Laws and bodies · 25%' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: /Sports/ })).toBeNull();
    expect(screen.getByRole('link', { name: 'Single question · 63%' }).getAttribute('href')).toBe('/pyqs?currentAffairs=true&format=SINGLE_CORRECT');
  });

  it('hides the pattern block when there are no past questions', async () => {
    routes({ '/pyqs/pattern': { ...pattern, questions: 0 } });
    renderPage(<Dashboard language="en" />);
    await waitFor(() => expect(screen.getByText('Question text q1')).toBeTruthy());
    expect(screen.queryByText('How current affairs is asked')).toBeNull();
  });

  it('asks the API for exactly three current-affairs past questions and renders them as cards', async () => {
    renderPage(<Dashboard language="en" />);
    await screen.findByText('Question text q1');
    expect(fake.calls.some((call) => call.path === '/pyqs?page=1&pageSize=3&currentAffairs=true')).toBe(true);
    const section = screen.getByRole('heading', { name: 'Past questions on current affairs' }).closest('section')!;
    const cards = within(section).getAllByRole('link').filter((link) => link.getAttribute('href')?.startsWith('/pyqs/'));
    expect(cards.map((card) => card.getAttribute('href'))).toEqual(['/pyqs/q1', '/pyqs/q2', '/pyqs/q3']);
    expect(within(cards[0]!).getByText('2023 · GS Paper I')).toBeTruthy();
    expect(within(cards[0]!).getByText('Statement-wise')).toBeTruthy();
    expect(within(cards[0]!).getByText('Pure current event')).toBeTruthy();
    expect(within(cards[0]!).getByText('Schemes and policies')).toBeTruthy();
    expect(within(cards[1]!).getByText('Static with a news hook')).toBeTruthy();
    expect(within(cards[2]!).queryByText('Descriptive')).toBeNull();
    expect(section.querySelector('.space-y-3')!.outerHTML).toMatchSnapshot('past-question strip');
  });

  it('shows the empty message when no past question matches', async () => {
    routes({ '/pyqs': [] });
    renderPage(<Dashboard language="en" />);
    const section = (await screen.findByRole('heading', { name: 'Past questions on current affairs' })).closest('section')!;
    await waitFor(() => expect(within(section).getByText(/./, { selector: 'div.border-dashed' })).toBeTruthy());
  });

  it('sends no answer key or admin field to the page, and has no axe violations', async () => {
    const { container } = renderPage(<Dashboard language="en" />);
    await screen.findByText('Question text q1');
    expect(container.innerHTML).not.toMatch(/correctOptionId|correctLabel|sourceText/);
    const result = await axe.run(container, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } });
    expect(result.violations.map((violation) => violation.id)).toEqual([]);
  });
});
