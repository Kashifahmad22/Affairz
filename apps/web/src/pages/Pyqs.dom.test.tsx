import { beforeEach, describe, expect, it, vi } from 'vitest';
import axe from 'axe-core';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { fake } from '../test/fakeApi';
import { renderPage } from '../test/renderPage';

vi.mock('../lib/api', async (importActual) => { const actual = await importActual<typeof import('../lib/api')>(); return { ...actual, ...(await import('../test/fakeApi')).makeFakeApi(actual.ApiError) }; });
const { Pyqs } = await import('./Pyqs');

const paper = { year: 2022, paperName: 'GS Paper I', examination: { name: 'UPPCS Prelims' } };
const list = [
  { id: 'a', questionEn: 'Which scheme was launched in 2022?', options: [], format: 'MULTIPLE_STATEMENTS', currentAffairsLevel: 2, currentAffairsType: 'SCHEME_OR_POLICY', paper: { ...paper, answerKeyKind: 'PROVISIONAL' }, subject: { nameEn: 'Polity' } },
  { id: 'b', questionEn: 'Write on federalism.', options: [], format: 'DESCRIPTIVE', marks: 15, wordLimit: 250, paper: { ...paper, paperName: 'Mains GS II' }, subject: null },
  { id: 'c', questionEn: 'Plain static question', options: [], format: 'SINGLE_CORRECT', currentAffairsLevel: 0, paper: { ...paper, answerKeyKind: 'PROVISIONAL' } },
];

describe('Pyqs list (current behaviour, pinned before PyqCard is extracted)', () => {
  beforeEach(() => { fake.reset(); fake.routes = { '/pyqs': list }; });

  it('shows the heading, the pattern link and a Start solving link that carries the filters', async () => {
    renderPage(<Pyqs />, '/pyqs?year=2022&currentAffairs=true');
    expect(screen.getByRole('heading', { level: 1, name: 'Previous Year Questions' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'how current affairs is asked' }).getAttribute('href')).toBe('/patterns');
    expect(screen.getByRole('link', { name: 'Start solving' }).getAttribute('href')).toBe('/pyqs/solve?year=2022&currentAffairs=true');
    await screen.findByText('Which scheme was launched in 2022?');
  });

  it('requests page 1 of 30 with only the filters in the address', async () => {
    renderPage(<Pyqs />, '/pyqs?year=2022&caType=SPORTS&junk=1');
    await screen.findByText('Which scheme was launched in 2022?');
    expect(fake.calls.map((call) => call.path)).toContain('/pyqs?page=1&pageSize=30&year=2022&caType=SPORTS');
  });

  it('renders each question as a link card with paper, subject, chips and the question', async () => {
    renderPage(<Pyqs />);
    await screen.findByText('Which scheme was launched in 2022?');
    const cards = screen.getAllByRole('link').filter((link) => link.getAttribute('href')?.startsWith('/pyqs/') && link.getAttribute('href') !== '/pyqs/solve');
    expect(cards.map((card) => card.getAttribute('href'))).toEqual(['/pyqs/a', '/pyqs/b', '/pyqs/c']);
    const [a, b, c] = cards.map((card) => within(card));
    expect(a!.getByText('2022 · GS Paper I · Polity')).toBeTruthy();
    expect(a!.getByText('Statement-wise')).toBeTruthy();
    expect(a!.getByText('Current affairs · Pure current event')).toBeTruthy();
    expect(a!.getByText('Schemes and policies')).toBeTruthy();
    expect(a!.getByTestId('answer-key-note').textContent).toBe('Provisional key');
    expect(b!.getByText('2022 · Mains GS II · Unclassified')).toBeTruthy();
    expect(b!.getByText('Mains · 15 marks · 250 words')).toBeTruthy();
    expect(b!.queryByText('Descriptive')).toBeNull();
    expect(c!.queryByText(/Current affairs ·/)).toBeNull();
    expect(c!.getByTestId('answer-key-note')).toBeTruthy();
    expect(c!.getByRole('heading', { level: 2, name: 'Plain static question' })).toBeTruthy();
    expect(document.querySelector('main, body')!.querySelector('.space-y-4')!.outerHTML).toMatchSnapshot('question list');
  });

  it('writes a filter into the address and sends it with the next request', async () => {
    renderPage(<Pyqs />);
    await screen.findByText('Which scheme was launched in 2022?');
    fireEvent.change(screen.getByLabelText('Current affairs'), { target: { value: 'true' } });
    await waitFor(() => expect(fake.calls.map((call) => call.path)).toContain('/pyqs?page=1&pageSize=30&currentAffairs=true'));
  });

  it('shows an empty message and a loading state', async () => {
    fake.routes = { '/pyqs': [] };
    renderPage(<Pyqs />);
    expect(screen.getByRole('status', { name: /Loading questions/ }) ?? screen.getByLabelText(/Loading questions/)).toBeTruthy();
    expect(await screen.findByText('No questions match these filters.')).toBeTruthy();
  });

  it('never receives an answer key and has no axe violations', async () => {
    const { container } = renderPage(<Pyqs />);
    await screen.findByText('Which scheme was launched in 2022?');
    expect(container.innerHTML).not.toMatch(/correctOptionId|correctLabel|sourceText/);
    const result = await axe.run(container, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } });
    expect(result.violations.map((violation) => violation.id)).toEqual([]);
  });
});
