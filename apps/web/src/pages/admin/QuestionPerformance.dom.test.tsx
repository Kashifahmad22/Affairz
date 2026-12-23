import { beforeEach, describe, expect, it, vi } from 'vitest';
import axe from 'axe-core';
import userEvent from '@testing-library/user-event';
import { screen, within } from '@testing-library/react';
import { fake, paged } from '../../test/fakeApi';
import { renderPage } from '../../test/renderPage';
import type { QuestionRow, QuestionsData } from './questionsModel';
import { kindFromParam, questionsPath, rowName, viewFromParam } from './questionsModel';

vi.mock('../../lib/api', async (importActual) => { const actual = await importActual<typeof import('../../lib/api')>(); return { ...actual, ...(await import('../../test/fakeApi')).makeFakeApi(actual.ApiError) }; });
const { QuestionPerformance } = await import('./QuestionPerformance');

const defs = { counted: 'Counted text.', rates: 'Rates text.', worthChecking: 'Worth checking text, not a finding that the key is wrong.' };
const rated = (over: Partial<QuestionRow> = {}): QuestionRow => ({ id: 'q1', year: 2023, paperName: 'Paper I', questionNumber: 7, subject: 'Indian Polity', snippet: 'Which of the following is correct?', sample: 'ok', answersSaved: 40, students: 32, right: 3, wrong: 29, skipped: 1, accuracyPercent: 9, worthChecking: true, mostChosenWrong: { label: 'B', sharePercent: 85 }, ...over });
const tooFew = (): QuestionRow => ({ id: 'q2', year: 2022, paperName: 'Paper II', questionNumber: null, subject: null, snippet: 'A small sample question', sample: 'too_few', answersSaved: 4, students: 4, right: null, wrong: null, skipped: null, accuracyPercent: null, worthChecking: false, mostChosenWrong: null });
const data = (rows: QuestionRow[], over: Partial<QuestionsData> = {}): QuestionsData => ({ kind: 'pyq', sort: 'missed', minScored: 20, minStudents: 5, total: rows.length, withheldForTooFewAnswers: 0, definitions: defs, rows, ...over });

describe('questionsModel', () => {
  it('reads the address safely and builds the right request', () => {
    expect(kindFromParam('practice')).toBe('practice'); expect(kindFromParam('x')).toBe('pyq'); expect(kindFromParam(null)).toBe('pyq');
    expect(viewFromParam('never')).toBe('never'); expect(viewFromParam('<script>')).toBe('missed');
    expect(questionsPath('pyq', 'missed', '')).toBe('/admin/insights/questions?kind=pyq&limit=50&sort=missed');
    expect(questionsPath('practice', 'never', 'abc')).toBe('/admin/insights/questions/never-attempted?kind=practice&limit=50&cursor=abc');
  });
  it('names a question by paper or by article', () => {
    expect(rowName(rated())).toBe('2023, Paper I, question 7');
    expect(rowName(tooFew())).toBe('2022, Paper II');
    expect(rowName({ id: 'n', snippet: 's', article: 'Budget', position: 2 })).toBe('Budget, question 2');
  });
});

describe('QuestionPerformance', () => {
  beforeEach(() => { fake.reset(); fake.routes = { '/admin/insights/questions': paged(data([rated()]), { limit: 50, nextCursor: null }), '/admin/insights/questions/never-attempted': paged(data([{ id: 'n1', year: 2021, paperName: 'Paper III', questionNumber: 4, snippet: 'Never tried' }], { sort: undefined }), { limit: 50, nextCursor: null }) }; });

  it('shows the most missed questions with counts, the flag and the most chosen wrong answer', async () => {
    renderPage(<QuestionPerformance />);
    const table = await screen.findByRole('table', { name: /Most missed/ });
    const row = within(table).getByRole('row', { name: /2023, Paper I, question 7/ });
    expect(row.textContent).toContain('9%'); expect(row.textContent).toContain('29');
    expect(row.textContent).toContain('Worth checking.');
    expect(row.textContent).toContain('Most chosen wrong answer: B, 85% of the wrong answers.');
    expect(row.textContent).toContain('Indian Polity');
    expect(fake.calls[0]!.path).toBe('/admin/insights/questions?kind=pyq&limit=50&sort=missed');
  });

  it('shows a question with too few answers without any rate', async () => {
    fake.routes['/admin/insights/questions'] = paged(data([tooFew()], { sort: 'attempts' }), { limit: 50, nextCursor: null });
    renderPage(<QuestionPerformance />, '/admin?section=content&view=attempts');
    const row = await screen.findByRole('row', { name: /2022, Paper II/ });
    expect(row.textContent).toContain('Too few answers: a rate needs 20 marked answers from 5 students.');
    expect(row.textContent).not.toMatch(/%/);
    expect(fake.calls[0]!.path).toContain('sort=attempts');
  });

  it('follows the address for kind and view, and changing a choice asks for the new list', async () => {
    const user = userEvent.setup();
    renderPage(<QuestionPerformance />, '/admin?section=content&kind=practice&view=never');
    expect(await screen.findByRole('table', { name: 'Questions no student has answered' })).toBeTruthy();
    expect(fake.calls[0]!.path).toBe('/admin/insights/questions/never-attempted?kind=practice&limit=50');
    await user.selectOptions(screen.getByLabelText('Show'), 'worth-checking');
    expect(await screen.findByRole('table', { name: /Worth checking/ })).toBeTruthy();
    expect(fake.calls[fake.calls.length - 1]!.path).toBe('/admin/insights/questions?kind=practice&limit=50&sort=worth-checking');
  });

  it('says how many were held back for too few answers, and asks for more pages with the token', async () => {
    const user = userEvent.setup();
    fake.routes['/admin/insights/questions'] = ({ query }: { query: URLSearchParams }) => query.get('cursor')
      ? paged(data([rated({ id: 'q3', questionNumber: 9 })], { total: 2, withheldForTooFewAnswers: 3 }), { limit: 50, nextCursor: null })
      : paged(data([rated()], { total: 2, withheldForTooFewAnswers: 3 }), { limit: 50, nextCursor: 'tok' });
    renderPage(<QuestionPerformance />);
    expect(await screen.findByText(/3 more have too few answers to rank/)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Show more' }));
    expect(await screen.findByRole('row', { name: /question 9/ })).toBeTruthy();
    expect(fake.calls[fake.calls.length - 1]!.path).toContain('cursor=tok');
    expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull();
  });

  it('keeps the plain definitions, and never offers the correct option or an explanation', async () => {
    renderPage(<QuestionPerformance />);
    await screen.findByRole('table', { name: /Most missed/ });
    expect(screen.getByText(/not a finding that the key is wrong/)).toBeTruthy();
    expect(screen.queryByText(/correct answer|explanation|answer key/i)).toBeNull();
  });

  it('says so when there is nothing to show', async () => {
    fake.routes['/admin/insights/questions'] = paged(data([], { total: 0 }), { limit: 50, nextCursor: null });
    renderPage(<QuestionPerformance />);
    expect(await screen.findByText('No question has enough answers to rank yet.')).toBeTruthy();
  });

  it('shows an error with a way to try again', async () => {
    fake.routes = {}; const user = userEvent.setup(); renderPage(<QuestionPerformance />);
    expect(await screen.findByRole('alert', {}, { timeout: 4000 })).toBeTruthy();
    fake.routes = { '/admin/insights/questions': paged(data([rated()]), { limit: 50, nextCursor: null }) };
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('table', { name: /Most missed/ })).toBeTruthy();
  });

  it('has no serious accessibility violations', async () => {
    fake.routes['/admin/insights/questions'] = paged(data([rated(), tooFew()]), { limit: 50, nextCursor: null });
    const { container } = renderPage(<QuestionPerformance />);
    await screen.findByRole('table', { name: /Most missed/ });
    const result = await axe.run(container, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } });
    expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
  });
});
