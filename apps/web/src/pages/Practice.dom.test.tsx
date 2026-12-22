import { beforeEach, describe, expect, it, vi } from 'vitest';
import axe from 'axe-core';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { fake } from '../test/fakeApi';
import { renderPage } from '../test/renderPage';

vi.mock('../lib/api', async (importActual) => { const actual = await importActual<typeof import('../lib/api')>(); return { ...actual, ...(await import('../test/fakeApi')).makeFakeApi(actual.ApiError) }; });
vi.mock('../lib/sound', async (importActual) => ({ ...(await importActual<typeof import('../lib/sound')>()), playCorrect: vi.fn(), primeSound: vi.fn() }));
const { Practice } = await import('./Practice');

const opts = (prefix: string, idIsLabel = false) => ['A', 'B', 'C', 'D'].map((label) => ({ id: idIsLabel ? label : `${prefix}${label}`, label, textEn: `${prefix} option ${label}` }));
const questions = [
  { kind: 'PYQ', id: 'q1', format: 'SINGLE_CORRECT', questionEn: 'First past question?', options: opts('q1'), subject: 'Indian Polity', paper: { year: 2021, paperName: 'GS Paper I' } },
  { kind: 'CA', id: 'q2', format: 'MULTIPLE_STATEMENTS', questionEn: 'Second magazine question?', options: opts('q2', true), subject: 'Indian Economy', article: { id: 'art9', headlineEn: 'An article headline', publishedAt: '2026-12-01' } },
  { kind: 'PYQ', id: 'q3', format: 'SINGLE_CORRECT', questionEn: 'Third past question?', options: opts('q3'), subject: 'Indian Polity', paper: { year: 2019, paperName: 'GS Paper I' } },
];
const reply = (outcome: string, correctOptionId: string, points = outcome === 'correct' ? 1 : 0) => ({ isCorrect: outcome === 'correct', outcome, points, repeat: false, correctOptionId, explanationEn: 'Because.' });

describe('Practice', () => {
  beforeEach(() => {
    fake.reset(); localStorage.clear();
    fake.routes = {
      '/practice/session': (r: { query: URLSearchParams }) => ({ available: { pyq: 40, ca: 92 }, questions: r.query.get('count') === '0' ? [] : questions }),
      '/practice/years': [2021, 2019], '/catalog/subjects': [], '/news/months': [],
      '/practice/check': (r: { init?: RequestInit }) => { const body = JSON.parse(String(r.init?.body)); if (body.selectedOptionId === null) return reply('skipped', body.pyqQuestionId === 'q3' ? 'q3B' : 'q1A', 0); return body.selectedOptionId === 'q1A' || body.selectedOptionId === 'q3B' ? reply('correct', body.selectedOptionId) : reply('wrong', 'q3B'); },
      '/practice/ca-check': { ...reply('wrong', 'B'), correctOptionId: 'B' },
    };
  });

  const start = async () => { renderPage(<Practice />, '/practice?source=MIXED&count=10'); fireEvent.click(await screen.findByRole('button', { name: /^Start/ })); await screen.findByText('Question 1 of 3'); };

  it('shows the set-up screen with source, filters and counts, and the available total', async () => {
    renderPage(<Practice />, '/practice');
    expect(screen.getByRole('heading', { level: 1, name: 'Set up your practice' })).toBeTruthy();
    expect(screen.getByText(/each right answer is 1 point and a wrong answer loses nothing/)).toBeTruthy();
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

  const flag = (n: number, flags: number[]) => { if (flags.includes(n)) fireEvent.click(screen.getByRole('button', { name: 'Flag for review' })); };
  const playAll = async (flags: number[] = []) => {
    await start();
    flag(1, flags);
    fireEvent.click(screen.getByRole('button', { name: /q1 option A/ })); await screen.findByText('Correct.');
    fireEvent.click(screen.getByRole('button', { name: 'Next question' })); await screen.findByText('Question 2 of 3');
    flag(2, flags);
    fireEvent.click(screen.getByRole('button', { name: 'Skip this question' })); await screen.findByText('Question 3 of 3');
    flag(3, flags);
    fireEvent.click(screen.getByRole('button', { name: /q3 option C/ })); await screen.findByText(/Not quite/);
    fireEvent.click(screen.getByRole('button', { name: 'See results' }));
    await screen.findByText('Set complete');
  };

  it('breaks the set down by subject and question style, weakest first', async () => {
    await playAll();
    const breakdown = screen.getByRole('heading', { name: 'Where the answers went' }).closest('section')!;
    const subjects = within(within(breakdown).getByRole('table', { name: /Accuracy by subject/ }));
    expect(subjects.getAllByRole('row').slice(1).map((row) => row.textContent)).toEqual(['Indian Polity11050%', 'Indian Economy001–']);
  });

  it('moves focus to the result heading when the set ends', async () => {
    await playAll();
    expect(document.activeElement?.textContent).toBe('Set complete');
  });

  it('reviews exactly the wrong and skipped questions (correct flagged ones excluded), without showing an answer first, and saves nothing', async () => {
    fake.routes = { ...fake.routes, '/practice/attempts': () => { throw new Error('must not be called'); }, '/practice/ca-attempts': () => { throw new Error('must not be called'); } };
    await playAll();
    const button = screen.getByRole('button', { name: 'Review mistakes (2)' });
    fireEvent.click(button);
    expect(await screen.findByText('Review 1 of 2')).toBeTruthy();
    expect(screen.getByText('Second magazine question?')).toBeTruthy();
    expect(screen.queryByText('First past question?')).toBeNull();
    expect(document.body.innerHTML).not.toMatch(/Because\.|Answer: B|correct answer is/);
    fireEvent.click(screen.getByRole('button', { name: /q2 option B/ }));
    expect(await screen.findByText(/The correct answer is B\./)).toBeTruthy();
    expect(screen.queryByText(/^-?\d+ points?$/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Next question' }));
    await screen.findByText('Review 2 of 2');
    fireEvent.click(screen.getByRole('button', { name: /q3 option B/ }));
    await screen.findByText('Correct.');
    fireEvent.click(screen.getByRole('button', { name: 'Finish review' }));
    expect(await screen.findByRole('heading', { name: 'Review finished' })).toBeTruthy();
    expect(document.activeElement?.textContent).toBe('Review finished');
    fireEvent.click(screen.getByRole('button', { name: 'Back to your results' }));
    expect(await screen.findByText('Set complete')).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Review mistakes (2)' }));
    expect(fake.calls.filter((c) => c.path === '/practice/attempts' || c.path === '/practice/ca-attempts')).toHaveLength(0);
  });

  it('keeps a correct but flagged question out of Review mistakes and offers it under Review flagged', async () => {
    await playAll([1]);
    expect(screen.getByRole('button', { name: 'Review mistakes (2)' })).toBeTruthy();
    const flaggedButton = screen.getByRole('button', { name: 'Review flagged (1)' });
    fireEvent.click(flaggedButton);
    expect(await screen.findByText('Review 1 of 1')).toBeTruthy();
    expect(screen.getByText('First past question?')).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Review flagged' })).toBeTruthy();
    expect(document.body.innerHTML).not.toMatch(/Because\.|correct answer is/);
    fireEvent.click(screen.getByRole('button', { name: /q1 option A/ }));
    expect(await screen.findByText('Correct.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Finish review' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Back to your results' }));
    expect(await screen.findByText('Set complete')).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Review flagged (1)' }));
    expect(fake.calls.filter((c) => c.path === '/practice/attempts' || c.path === '/practice/ca-attempts')).toHaveLength(0);
  });

  it('shows the two reviews without overlap when right, skipped and wrong questions are all flagged', async () => {
    await playAll([1, 2, 3]);
    expect(screen.getByRole('button', { name: 'Review mistakes (2)' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Review flagged (1)' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Review mistakes (2)' }));
    expect(await screen.findByText('Review 1 of 2')).toBeTruthy();
    expect(screen.getByText('Second magazine question?')).toBeTruthy();
    expect(screen.queryByText('First past question?')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /q2 option B/ })); await screen.findByText(/The correct answer is B\./);
    fireEvent.click(screen.getByRole('button', { name: 'Next question' }));
    expect(await screen.findByText('Review 2 of 2')).toBeTruthy();
    expect(screen.getByText('Third past question?')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Stop reviewing' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Review flagged (1)' }));
    expect(await screen.findByText('Review 1 of 1')).toBeTruthy();
    expect(screen.getByText('First past question?')).toBeTruthy();
    expect(screen.queryByText('Second magazine question?')).toBeNull();
  });

  it('has no Review flagged action when the only flagged question is already a mistake', async () => {
    await playAll([3]);
    expect(screen.getByRole('button', { name: 'Review mistakes (2)' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Review flagged/ })).toBeNull();
  });

  it('has no Review flagged action when nothing is flagged', async () => {
    await playAll();
    expect(screen.queryByRole('button', { name: /Review flagged/ })).toBeNull();
  });

  it('flagging a skipped question does not change the mistakes count', async () => {
    await playAll([2]);
    expect(screen.getByRole('button', { name: 'Review mistakes (2)' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Review flagged/ })).toBeNull();
  });

  it('shows only Review flagged when every question was right but one was flagged', async () => {
    fake.routes = { ...fake.routes, '/practice/check': (r: { init?: RequestInit }) => reply('correct', JSON.parse(String(r.init?.body)).selectedOptionId) };
    await start();
    fireEvent.click(screen.getByRole('button', { name: 'Flag for review' }));
    fireEvent.click(screen.getByRole('button', { name: /q1 option A/ })); await screen.findByText('Correct.');
    fireEvent.click(screen.getByRole('button', { name: 'End this set' }));
    expect(await screen.findByRole('button', { name: 'Review flagged (1)' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Review mistakes/ })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Worth another look' })).toBeNull();
  });

  it('shows an empty-state message, not a score, when a set is ended with nothing answered', async () => {
    await start();
    fireEvent.click(screen.getByRole('button', { name: 'End this set' }));
    expect(await screen.findByText(/before answering anything, so there is no score yet/)).toBeTruthy();
    expect(screen.queryByText(/\d+ \/ \d+/)).toBeNull();
    expect(screen.queryByRole('button', { name: /Review mistakes/ })).toBeNull();
  });

  it('says there is no accuracy when every question was skipped', async () => {
    await start();
    fireEvent.click(screen.getByRole('button', { name: 'Skip this question' })); await screen.findByText('Question 2 of 3');
    fireEvent.click(screen.getByRole('button', { name: 'End this set' }));
    expect(await screen.findByText(/skipped every question, so there is no accuracy/)).toBeTruthy();
  });

  it('answers and moves on from the keyboard, and lists the keys on screen', async () => {
    await start();
    expect(screen.getByText(/Keyboard: press 1–4 or A–D/)).toBeTruthy();
    fireEvent.keyDown(document.body, { key: '1' });
    expect(await screen.findByText('Correct.')).toBeTruthy();
    await waitFor(() => expect(document.activeElement?.textContent).toBe('Next question'));
    fireEvent.keyDown(document.body, { key: 'n' });
    expect(await screen.findByText('Question 2 of 3')).toBeTruthy();
    fireEvent.keyDown(document.body, { key: 'b' });
    expect(await screen.findByText(/Not quite|Correct\./)).toBeTruthy();
    expect(fake.calls.filter((c) => c.path === '/practice/ca-check')).toHaveLength(1);
  });

  it('ignores the shortcut keys while typing in a field', async () => {
    await start();
    const input = document.createElement('input'); document.body.appendChild(input);
    fireEvent.keyDown(input, { key: '1' });
    expect(screen.queryByText('Correct.')).toBeNull();
    input.remove();
  });
});
