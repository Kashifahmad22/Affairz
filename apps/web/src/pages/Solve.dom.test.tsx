import { beforeEach, describe, expect, it, vi } from 'vitest';
import axe from 'axe-core';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { fake } from '../test/fakeApi';
import { renderPage } from '../test/renderPage';

vi.mock('../lib/api', async (importActual) => { const actual = await importActual<typeof import('../lib/api')>(); return { ...actual, ...(await import('../test/fakeApi')).makeFakeApi(actual.ApiError) }; });
vi.mock('../lib/sound', async (importActual) => ({ ...(await importActual<typeof import('../lib/sound')>()), playCorrect: vi.fn(), primeSound: vi.fn() }));
const { Solve } = await import('./Solve');

const paper = { year: 2022, paperName: 'GS Paper I', answerKeyKind: 'PROVISIONAL', examination: { name: 'UPPCS Prelims' } };
const make = (id: string) => ({ id, questionEn: `Question ${id}?`, options: ['A', 'B', 'C', 'D'].map((label) => ({ id: `${id}${label}`, label, textEn: `${id} option ${label}` })), paper });
const scheme = { marksPerQuestion: 2, negativeMarks: 0.66 };
const reply = (outcome: string, points: number, correctOptionId: string) => ({ isCorrect: outcome === 'correct', outcome, points, repeat: false, correctOptionId, explanationEn: 'Why.' });

describe('Solve (current behaviour, pinned before the result view is added)', () => {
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
});
