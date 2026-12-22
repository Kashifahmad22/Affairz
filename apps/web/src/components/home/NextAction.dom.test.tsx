import { beforeEach, describe, expect, it, vi } from 'vitest';
import axe from 'axe-core';
import { screen, waitFor } from '@testing-library/react';
import { fake } from '../../test/fakeApi';
import { renderPage } from '../../test/renderPage';

vi.mock('../../lib/api', async (importActual) => { const actual = await importActual<typeof import('../../lib/api')>(); return { ...actual, ...(await import('../../test/fakeApi')).makeFakeApi(actual.ApiError) }; });
const { NextAction } = await import('./NextAction');

const tally = (correct: number, wrong: number) => ({ attempted: correct + wrong, correct, wrong, skipped: 0, unscored: 0, points: correct, accuracy: 0 });
const progress = (bySubject: { subject: string; correct: number; wrong: number }[], attempted = 12) => ({ totals: tally(attempted, 0), streak: { current: 1, best: 1, studiedToday: false }, today: '2026-12-20', days: [], bySubject: bySubject.map((row) => ({ ...tally(row.correct, row.wrong), subject: row.subject })), recent: [] });
const edition = { paper: 'the-hindu', paperName: 'The Hindu', date: '2026-12-19', editionLabel: null };
const link = () => screen.getByRole('link') as HTMLAnchorElement;

describe('NextAction on the home page', () => {
  beforeEach(() => {
    fake.reset(); localStorage.clear();
    fake.routes = { '/news/editions': [edition], '/catalog/subjects': [{ id: 'sub-polity', nameEn: 'Polity' }], '/practice/progress': progress([]) };
  });

  it('suggests the latest edition to a visitor and asks for no personal data', async () => {
    renderPage(<NextAction />);
    expect(await screen.findByRole('heading', { name: 'Read the latest edition' })).toBeTruthy();
    expect(screen.getByText('The Hindu, 19 December 2026 is the newest daily brief.')).toBeTruthy();
    expect(link().getAttribute('href')).toBe('/news/edition/the-hindu/2026-12-19');
    expect(fake.calls.some((call) => call.path.startsWith('/practice/progress'))).toBe(false);
  });

  it('suggests the weakest subject, with its own numbers, to a signed-in student', async () => {
    localStorage.setItem('affairz_token', 't');
    fake.routes['/practice/progress'] = progress([{ subject: 'Polity', correct: 4, wrong: 6 }, { subject: 'History', correct: 9, wrong: 1 }]);
    renderPage(<NextAction />);
    expect(await screen.findByRole('heading', { name: 'Practise Polity' })).toBeTruthy();
    expect(screen.getByText('You answered 4 of 10 Polity questions correctly. A short set will help.')).toBeTruthy();
    expect(link().textContent).toBe('Practise 10 questions');
    expect(link().getAttribute('href')).toBe('/practice?source=MIXED&count=10&subjectId=sub-polity');
  });

  it('keeps the thresholds: exactly 60% right, or fewer than 5 scored answers, is not weak', async () => {
    localStorage.setItem('affairz_token', 't');
    fake.routes['/practice/progress'] = progress([{ subject: 'Polity', correct: 6, wrong: 4 }, { subject: 'History', correct: 0, wrong: 4 }]);
    renderPage(<NextAction />);
    expect(await screen.findByRole('heading', { name: 'Read the latest edition' })).toBeTruthy();
  });

  it('still shows a suggestion when progress fails to load', async () => {
    localStorage.setItem('affairz_token', 't');
    delete fake.routes['/practice/progress'];
    renderPage(<NextAction />);
    expect(await screen.findByRole('heading', { name: 'Read the latest edition' })).toBeTruthy();
  });

  it('still shows a suggestion when the editions fail, and falls back to the pattern page for a visitor', async () => {
    delete fake.routes['/news/editions'];
    renderPage(<NextAction />);
    expect(await screen.findByRole('heading', { name: 'See how current affairs is asked' })).toBeTruthy();
    expect(link().getAttribute('href')).toBe('/patterns');
  });

  it('suggests a first set to a signed-in student with no answers and no edition', async () => {
    localStorage.setItem('affairz_token', 't');
    fake.routes['/news/editions'] = [];
    fake.routes['/practice/progress'] = progress([], 0);
    renderPage(<NextAction />);
    expect(await screen.findByRole('heading', { name: 'Try a 10-question mixed set' })).toBeTruthy();
    expect(link().getAttribute('href')).toBe('/practice?source=MIXED&count=10');
  });

  it('shows a busy placeholder while loading, then exactly one primary action', async () => {
    renderPage(<NextAction />);
    expect(document.querySelector('[aria-busy="true"]')).toBeTruthy();
    await waitFor(() => expect(screen.getAllByRole('link')).toHaveLength(1));
    expect(document.querySelector('.btn-primary')).toBeTruthy();
  });

  it('has no axe violations and carries no answer data', async () => {
    const { container } = renderPage(<NextAction />);
    await screen.findByRole('heading', { level: 2 });
    const result = await axe.run(container, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } });
    expect(result.violations.map((violation) => violation.id)).toEqual([]);
    expect(container.innerHTML).not.toMatch(/correctOptionId|correctLabel|sourceText/);
  });
});
