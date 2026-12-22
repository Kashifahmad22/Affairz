import { beforeEach, describe, expect, it, vi } from 'vitest';
import axe from 'axe-core';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { fake } from '../test/fakeApi';
import { renderPage } from '../test/renderPage';

vi.mock('../lib/api', async (importActual) => { const actual = await importActual<typeof import('../lib/api')>(); return { ...actual, ...(await import('../test/fakeApi')).makeFakeApi(actual.ApiError) }; });
vi.mock('../lib/sound', async (importActual) => ({ ...(await importActual<typeof import('../lib/sound')>()), playCorrect: vi.fn(), primeSound: vi.fn() }));
const { Solve } = await import('./Solve');

const paper = { year: 2022, paperName: 'GS Paper I', answerKeyKind: 'PROVISIONAL', examination: { name: 'UPPCS Prelims' } };
const make = (id: string, subject: string | null = id === 's1' ? 'Polity' : 'Economy') => ({ id, format: 'SINGLE_CORRECT', subject: subject ? { nameEn: subject } : null, questionEn: `Question ${id}?`, options: ['A', 'B', 'C', 'D'].map((label) => ({ id: `${id}${label}`, label, textEn: `${id} option ${label}` })), paper });
const scheme = { marksPerQuestion: 2, negativeMarks: 0.66 };
const reply = (outcome: string, points: number, correctOptionId: string) => ({ isCorrect: outcome === 'correct', outcome, points, repeat: false, correctOptionId, explanationEn: 'Why.' });

describe('Solve', () => {
  beforeEach(() => {
    fake.reset(); localStorage.clear();
    let served = 0;
    fake.routes = {
      '/practice/next': (r: { query: URLSearchParams }) => { const exclude = (r.query.get('exclude') ?? '').split(',').filter(Boolean); served = exclude.length; return served >= 2 ? { question: null, scheme, remaining: 0 } : { question: make(`s${served + 1}`), scheme, remaining: 2 - served }; },
      '/practice/check': (r: { init?: RequestInit }) => { const body = JSON.parse(String(r.init?.body)); if (body.selectedOptionId === null) return reply('skipped', 0, 'x'); return body.selectedOptionId === 's1A' ? reply('correct', 2, 's1A') : reply('wrong', -0.66, 's2B'); },
    };
  });

  it('shows the exam marking scheme, the running tally and what is left', async () => {
    renderPage(<Solve />, '/pyqs/solve?year=2022');
    expect(await screen.findByText(/UPPCS Prelims · 2022 · GS Paper I · \+2 right, −0.66 wrong, 0 skipped/)).toBeTruthy();
    expect(screen.getByText('2 left in this set')).toBeTruthy();
    expect(screen.getByLabelText('This session').textContent).toMatch(/0 answered0 right0 wrong0 skipped0 marks/);
    expect(fake.calls[0]!.path).toBe('/practice/next?year=2022');
  });

  it('keeps the old wording when no marking scheme is set', async () => {
    fake.routes = { ...fake.routes, '/practice/next': { question: make('s1'), scheme: null, remaining: 1 } };
    renderPage(<Solve />, '/pyqs/solve');
    expect(await screen.findByText(/No marking scheme set, scored 1 for right and 0 otherwise/)).toBeTruthy();
  });

  it('answers, tallies marks, moves on, and ends with the finished message', async () => {
    renderPage(<Solve />, '/pyqs/solve');
    fireEvent.click(await screen.findByRole('button', { name: /s1 option A/ }));
    expect(await screen.findByText('Correct.')).toBeTruthy();
    expect(screen.getByText('Question 1 of 2')).toBeTruthy();
    expect(screen.getByLabelText('This session').textContent).toMatch(/1 answered1 right0 wrong0 skipped\+2 marks/);
    fireEvent.click(screen.getByRole('button', { name: 'Next question' }));
    fireEvent.click(await screen.findByRole('button', { name: /s2 option C/ }));
    expect(await screen.findByText(/Not quite/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Next question' }));
    expect(await screen.findByRole('heading', { name: 'You have finished this set.' })).toBeTruthy();
    expect(screen.getByText('You scored +1.34 marks.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Choose another set' }).getAttribute('href')).toBe('/pyqs');
  });

  it('says so when nothing is left to solve', async () => {
    fake.routes = { ...fake.routes, '/practice/next': { question: null, scheme: null, remaining: 0 } };
    renderPage(<Solve />, '/pyqs/solve');
    expect(await screen.findByRole('heading', { name: 'No unsolved questions here.' })).toBeTruthy();
  });

  it('shows an error when the question cannot be loaded, and has no axe violations on a question', async () => {
    fake.routes = { ...fake.routes, '/practice/next': () => { throw new Error('down'); } };
    const { unmount } = renderPage(<Solve />, '/pyqs/solve');
    expect((await screen.findByRole('alert')).textContent).toMatch(/Could not load the next question/);
    unmount();
    fake.routes = { ...fake.routes, '/practice/next': { question: make('s1'), scheme, remaining: 2 } };
    const { container } = renderPage(<Solve />, '/pyqs/solve');
    await screen.findByRole('button', { name: /s1 option A/ });
    expect(container.innerHTML).not.toMatch(/correctOptionId|correctLabel|Why\./);
    const result = await axe.run(container, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } });
    expect(result.violations.map((v) => v.id)).toEqual([]);
    await waitFor(() => undefined);
  });

  const finishBoth = async (flags: number[] = []) => {
    renderPage(<Solve />, '/pyqs/solve');
    await screen.findByRole('button', { name: /s1 option A/ });
    if (flags.includes(1)) fireEvent.click(screen.getByRole('button', { name: 'Flag for review' }));
    fireEvent.click(screen.getByRole('button', { name: /s1 option A/ })); await screen.findByText('Correct.');
    fireEvent.click(screen.getByRole('button', { name: 'Next question' }));
    await screen.findByRole('button', { name: /s2 option C/ });
    if (flags.includes(2)) fireEvent.click(screen.getByRole('button', { name: 'Flag for review' }));
    fireEvent.click(screen.getByRole('button', { name: /s2 option C/ })); await screen.findByText(/Not quite/);
    fireEvent.click(screen.getByRole('button', { name: 'Next question' }));
    await screen.findByRole('heading', { name: 'You have finished this set.' });
  };

  it('shows the marking-scheme result: marks, accuracy, marks lost and the breakdown', async () => {
    await finishBoth();
    expect(document.activeElement?.textContent).toBe('You have finished this set.');
    expect(screen.getByText('50% of the questions you answered were right.')).toBeTruthy();
    const breakdown = screen.getByRole('heading', { name: 'Where the answers went' }).closest('section')!;
    expect(breakdown.textContent).toMatch(/0\.66 marks were lost to 1 wrong answer/);
    expect(within(breakdown).getAllByRole('row').slice(1, 3).map((row) => row.textContent)).toEqual(['Economy0100%', 'Polity100100%']);
  });

  it('shows marks lost to two decimals', async () => {
    fake.routes = { ...fake.routes, '/practice/check': (r: { init?: RequestInit }) => (JSON.parse(String(r.init?.body)).selectedOptionId === 's1A' ? reply('correct', 2, 's1A') : reply('wrong', -0.4444444444, 's2B')) };
    await finishBoth();
    expect(screen.getByRole('heading', { name: 'Where the answers went' }).closest('section')!.textContent).toMatch(/0\.44 marks were lost to 1 wrong answer/);
  });

  it('reviews the wrong question again without showing the answer first, and saves nothing', async () => {
    fake.routes = { ...fake.routes, '/practice/attempts': () => { throw new Error('must not be called'); } };
    await finishBoth();
    fireEvent.click(screen.getByRole('button', { name: 'Review mistakes (1)' }));
    expect(await screen.findByText('Review 1 of 1')).toBeTruthy();
    expect(screen.getByText('Question s2?')).toBeTruthy();
    expect(document.body.innerHTML).not.toMatch(/Why\.|correct answer is/);
    fireEvent.click(screen.getByRole('button', { name: /s2 option B/ }));
    expect(await screen.findByText(/Correct\.|Not quite/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Finish review' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Back to your results' }));
    expect(await screen.findByRole('heading', { name: 'You have finished this set.' })).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Review mistakes (1)' }));
    expect(fake.calls.some((c) => c.path === '/practice/attempts')).toBe(false);
  });

  it('keeps a correct but flagged question out of Review mistakes and offers it under Review flagged', async () => {
    fake.routes = { ...fake.routes, '/practice/attempts': () => { throw new Error('must not be called'); } };
    await finishBoth([1]);
    expect(screen.getByRole('button', { name: 'Review mistakes (1)' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Review flagged (1)' }));
    expect(await screen.findByText('Review 1 of 1')).toBeTruthy();
    expect(screen.getByText('Question s1?')).toBeTruthy();
    expect(screen.queryByText('Question s2?')).toBeNull();
    expect(screen.getByRole('region', { name: 'Review flagged' })).toBeTruthy();
    expect(document.body.innerHTML).not.toMatch(/Why\.|correct answer is/);
    fireEvent.click(screen.getByRole('button', { name: /s1 option A/ }));
    expect(await screen.findByText(/Correct\.|Not quite/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Finish review' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Back to your results' }));
    expect(await screen.findByRole('heading', { name: 'You have finished this set.' })).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Review flagged (1)' }));
    expect(fake.calls.some((c) => c.path === '/practice/attempts')).toBe(false);
  });

  it('does not offer a wrong and flagged question twice', async () => {
    await finishBoth([2]);
    expect(screen.getByRole('button', { name: 'Review mistakes (1)' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Review flagged/ })).toBeNull();
  });

  it('offers both reviews without overlap when a right and a wrong question are flagged', async () => {
    await finishBoth([1, 2]);
    expect(screen.getByRole('button', { name: 'Review mistakes (1)' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Review flagged (1)' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Review mistakes (1)' }));
    expect(await screen.findByText('Question s2?')).toBeTruthy();
    expect(screen.queryByText('Question s1?')).toBeNull();
  });

  it('has no Review flagged action when nothing is flagged', async () => {
    await finishBoth();
    expect(screen.queryByRole('button', { name: /Review flagged/ })).toBeNull();
  });

  it('shows a progress counter and bar, and ends early with a result', async () => {
    renderPage(<Solve />, '/pyqs/solve');
    expect(await screen.findByText('Question 1 of 2')).toBeTruthy();
    expect(screen.getByRole('progressbar', { name: 'Progress through this set' })).toBeTruthy();
    expect(screen.getByText(/Solve mode: marked like the exam/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'End this set' }));
    expect(await screen.findByRole('heading', { name: 'You ended the set early.' })).toBeTruthy();
    expect(screen.getByText(/no score yet/)).toBeTruthy();
  });

  it('keeps the no-scheme wording on the result when the paper has no marking scheme', async () => {
    fake.routes = { ...fake.routes, '/practice/next': (r: { query: URLSearchParams }) => ((r.query.get('exclude') ?? '') ? { question: null, scheme: null, remaining: 0 } : { question: make('s1'), scheme: null, remaining: 1 }) };
    renderPage(<Solve />, '/pyqs/solve');
    fireEvent.click(await screen.findByRole('button', { name: /s1 option A/ })); await screen.findByText('Correct.');
    fireEvent.click(screen.getByRole('button', { name: 'Next question' }));
    expect(await screen.findByText(/No marking scheme is set for these papers, so a right answer scored 1/)).toBeTruthy();
  });

  it('answers and moves on from the keyboard', async () => {
    renderPage(<Solve />, '/pyqs/solve');
    await screen.findByText('Question 1 of 2');
    expect(screen.getByText(/Keyboard: press 1–4 or A–D/)).toBeTruthy();
    fireEvent.keyDown(document.body, { key: 'a' });
    expect(await screen.findByText('Correct.')).toBeTruthy();
    fireEvent.keyDown(document.body, { key: 'Enter' });
    expect(await screen.findByText('Question 2 of 2')).toBeTruthy();
  });
});
