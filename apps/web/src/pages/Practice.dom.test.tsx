import { beforeEach, describe, expect, it, vi } from 'vitest';
import axe from 'axe-core';
import { fireEvent, screen, within } from '@testing-library/react';
import { fake } from '../test/fakeApi';
import { renderPage } from '../test/renderPage';

vi.mock('../lib/api', async (importActual) => { const actual = await importActual<typeof import('../lib/api')>(); return { ...actual, ...(await import('../test/fakeApi')).makeFakeApi(actual.ApiError) }; });
vi.mock('../lib/sound', async (importActual) => ({ ...(await importActual<typeof import('../lib/sound')>()), playCorrect: vi.fn(), primeSound: vi.fn() }));
const { Practice } = await import('./Practice');

const opts = (prefix: string) => ['A', 'B', 'C', 'D'].map((label) => ({ id: `${prefix}${label}`, label, textEn: `${prefix} option ${label}` }));
const questions = [
  { kind: 'PYQ', id: 'q1', format: 'SINGLE_CORRECT', questionEn: 'First past question?', options: opts('q1'), subject: 'Indian Polity', paper: { year: 2021, paperName: 'GS Paper I' } },
  { kind: 'CA', id: 'q2', format: 'MULTIPLE_STATEMENTS', questionEn: 'Second magazine question?', options: opts('q2'), subject: 'Indian Economy', article: { id: 'art9', headlineEn: 'An article headline', publishedAt: '2026-12-01' } },
  { kind: 'PYQ', id: 'q3', format: 'SINGLE_CORRECT', questionEn: 'Third past question?', options: opts('q3'), subject: 'Indian Polity', paper: { year: 2019, paperName: 'GS Paper I' } },
];
const reply = (outcome: string, correctOptionId: string, points = outcome === 'correct' ? 1 : 0) => ({ isCorrect: outcome === 'correct', outcome, points, repeat: false, correctOptionId, explanationEn: 'Because.' });

describe('Practice (current behaviour, pinned before the page is split and extended)', () => {
  beforeEach(() => {
    fake.reset(); localStorage.clear();
    fake.routes = {
      '/practice/session': (r: { query: URLSearchParams }) => ({ available: { pyq: 40, ca: 92 }, questions: r.query.get('count') === '0' ? [] : questions }),
      '/practice/years': [2021, 2019], '/catalog/subjects': [], '/news/months': [],
      '/practice/check': (r: { init?: RequestInit }) => { const body = JSON.parse(String(r.init?.body)); if (body.selectedOptionId === null) return reply('skipped', body.pyqQuestionId === 'q3' ? 'q3B' : 'q1A', 0); return body.selectedOptionId === 'q1A' ? reply('correct', 'q1A') : reply('wrong', 'q3B'); },
      '/practice/ca-check': { ...reply('wrong', 'B'), correctOptionId: 'B' },
    };
  });

  const start = async () => { renderPage(<Practice />, '/practice?source=MIXED&count=10'); fireEvent.click(await screen.findByRole('button', { name: /^Start/ })); await screen.findByText('Question 1 of 3'); };

  it('shows the set-up screen with source, filters and counts, and the available total', async () => {
    renderPage(<Practice />, '/practice');
    expect(screen.getByRole('heading', { level: 1, name: 'Set up your practice' })).toBeTruthy();
    expect(screen.getByText(/Each right answer is 1 point/)).toBeTruthy();
    expect(await screen.findByText(/132 questions match/)).toBeTruthy();
    expect(screen.getAllByRole('radio').map((radio) => radio.closest('label')!.textContent)).toEqual(['Past questionsReal UPPSC Prelims questions from earlier years', 'Current affairsQuestions written from the monthly magazines', 'MixedBoth, shuffled together']);
    expect(screen.getByRole('link', { name: 'Solve past papers' }).getAttribute('href')).toBe('/pyqs/solve');
  });

  it('asks for the chosen number of questions when the set starts', async () => {
    await start();
    const call = fake.calls.find((c) => c.path.startsWith('/practice/session?') && !c.path.includes('count=0'))!;
    expect(call.path).toContain('count=10');
  });

  it('shows an error when no question matches', async () => {
    fake.routes = { ...fake.routes, '/practice/session': { available: { pyq: 5, ca: 5 }, questions: [] } };
    renderPage(<Practice />, '/practice');
    fireEvent.click(await screen.findByRole('button', { name: /^Start/ }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/No questions match/);
  });

  it('plays a set: progress, answer, skip, then the summary with the questions worth another look', async () => {
    await start();
    expect(screen.getByRole('progressbar', { name: 'Progress through this set' }).getAttribute('aria-valuenow')).toBe('0');
    fireEvent.click(screen.getByRole('button', { name: /q1 option A/ }));
    expect(await screen.findByText('Correct.')).toBeTruthy();
    expect(screen.getByText('1 right so far')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Next question' }));
    await screen.findByText('Question 2 of 3');
    expect(screen.getByText(/Current affairs · Indian Economy/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Skip this question' }));
    await screen.findByText('Question 3 of 3');
    fireEvent.click(screen.getByRole('button', { name: /q3 option C/ }));
    expect(await screen.findByText(/Not quite\. The correct answer is B\./)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'See results' }));
    expect(await screen.findByText('Set complete')).toBeTruthy();
    expect(screen.getByText('1 / 3')).toBeTruthy();
    expect(screen.getByText(/50% of the questions you answered were right/)).toBeTruthy();
    const review = screen.getByRole('heading', { name: 'Worth another look' }).closest('section')!;
    expect(within(review).getAllByRole('listitem')).toHaveLength(2);
    expect(within(review).getByText('Answer: B. q3 option B')).toBeTruthy();
    expect(within(review).getByText('Skipped')).toBeTruthy();
    expect(within(review).getByRole('link', { name: 'Open this question' }).getAttribute('href')).toBe('/pyqs/q3');
    expect(screen.getByRole('link', { name: 'Create an account' })).toBeTruthy();
  });

  it('ending a set early shows the summary of what was answered', async () => {
    await start();
    fireEvent.click(screen.getByRole('button', { name: /q1 option A/ }));
    await screen.findByText('Correct.');
    fireEvent.click(screen.getByRole('button', { name: 'End this set' }));
    expect(await screen.findByText('Set complete')).toBeTruthy();
    expect(screen.getByText('1 / 1')).toBeTruthy();
  });

  it('never has the answer in the page before an option is chosen, and has no axe violations on the set-up and question screens', async () => {
    const { container } = renderPage(<Practice />, '/practice');
    await screen.findByText(/132 questions match/);
    let result = await axe.run(container, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } });
    expect(result.violations.map((v) => v.id)).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: /^Start/ }));
    await screen.findByText('Question 1 of 3');
    expect(container.innerHTML).not.toMatch(/correctOptionId|correctLabel|Because\./);
    result = await axe.run(container, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } });
    expect(result.violations.map((v) => v.id)).toEqual([]);
  });

  it('pins the summary markup', async () => {
    await start();
    fireEvent.click(screen.getByRole('button', { name: /q1 option A/ })); await screen.findByText('Correct.');
    fireEvent.click(screen.getByRole('button', { name: 'End this set' }));
    const heading = await screen.findByText('Set complete');
    expect(heading.closest('section')!.outerHTML).toMatchSnapshot('summary');
  });
  it('pins the player markup', async () => {
    await start();
    expect(screen.getByText('Question 1 of 3').closest('section')!.outerHTML).toMatchSnapshot('player');
  });
});
