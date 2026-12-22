import { beforeEach, describe, expect, it, vi } from 'vitest';
import axe from 'axe-core';
import userEvent from '@testing-library/user-event';
import { screen, within } from '@testing-library/react';
import { fake } from '../../test/fakeApi';
import { renderPage } from '../../test/renderPage';
import type { Learning } from './learningModel';

vi.mock('../../lib/api', async (importActual) => { const actual = await importActual<typeof import('../../lib/api')>(); return { ...actual, ...(await import('../../test/fakeApi')).makeFakeApi(actual.ApiError) }; });
const { LearningInsights } = await import('./LearningInsights');

const data = (window = 30, over: Partial<Learning> = {}): Learning => ({
  asOf: '2026-12-22T10:30:00.000Z', today: '2026-12-22', timeZone: 'Asia/Kolkata', windowDays: window, minGroup: 5,
  modeSplit: { pyqSolve: 40, pyqPractice: 120, currentAffairsPractice: 75 },
  distribution: { studentsAnswering: 31, buckets: [{ key: 'b1', label: '1 to 4 questions', withheld: false, students: 18 }, { key: 'b2', label: '5 to 19 questions', withheld: false, students: 9 }, { key: 'b3', label: '20 to 49 questions', withheld: true, students: null }, { key: 'b4', label: '50 or more questions', withheld: true, students: null }] },
  subjectAccuracy: [
    { subject: 'Indian Polity', withheld: false, students: 22, scored: 140, correct: 98, wrong: 42, accuracyPercent: 70 },
    { subject: 'Geography', withheld: true, students: null, scored: null, correct: null, wrong: null, accuracyPercent: null },
  ],
  cohorts: [
    { weekStart: '2026-12-07', status: 'ok', signedUp: 12, answeredLater: 5 },
    { weekStart: '2026-12-14', status: 'withheld', signedUp: null, answeredLater: null },
    { weekStart: '2026-12-21', status: 'too_recent', signedUp: 8, answeredLater: null },
  ],
  definitions: { modeSplit: 'Mode text.', distribution: 'Distribution text.', subjectAccuracy: 'Subject text.', cohorts: 'Cohort text: came back and answered, not app retention.' },
  ...over,
});

describe('LearningInsights', () => {
  beforeEach(() => { fake.reset(); fake.routes = { '/admin/insights/learning': ({ query }: { query: URLSearchParams }) => data(Number(query.get('window'))) }; });

  it('asks for the chosen period and shows the answers by mode', async () => {
    renderPage(<LearningInsights days={90} />);
    const box = await screen.findByRole('region', { name: 'Answers by where they were saved' });
    expect(fake.calls[0]!.path).toBe('/admin/insights/learning?window=90');
    expect(within(box).getByText('120')).toBeTruthy();
  });

  it('shows a subject with its counts and a small one only as "not shown", with no number', async () => {
    renderPage(<LearningInsights days={30} />);
    const table = await screen.findByRole('table', { name: /Accuracy by subject/ });
    const polity = within(table).getByRole('row', { name: /Indian Polity/ });
    expect(polity.textContent).toContain('70%'); expect(polity.textContent).toContain('140');
    const geography = within(table).getByRole('row', { name: /Geography/ });
    expect(geography.textContent).toContain('Fewer than 5 students, not shown');
    expect(geography.textContent).not.toMatch(/\d%|\b\d{2,}\b/);
  });

  it('withholds small buckets and explains cohorts that are too small or too recent', async () => {
    renderPage(<LearningInsights days={30} />);
    const dist = await screen.findByRole('region', { name: 'Students by questions answered' });
    expect(within(dist).getAllByText('Fewer than 5, not shown')).toHaveLength(2);
    const table = screen.getByRole('table', { name: /Sign-up weeks/ });
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows[0]!.textContent).toContain('42%');
    expect(rows[1]!.textContent).toContain('Fewer than 5'); expect(rows[1]!.textContent).toContain('Not shown');
    expect(rows[2]!.textContent).toContain('Too early'); expect(rows[2]!.textContent).not.toContain('%');
  });

  it('keeps a definition with every group, and calls the cohort figure "came back and answered", not retention', async () => {
    renderPage(<LearningInsights days={30} />);
    await screen.findByRole('heading', { name: 'Accuracy by subject' });
    expect(screen.getAllByText('How this is counted')).toHaveLength(4);
    expect(screen.getByText(/not app retention/)).toBeTruthy();
    expect(screen.queryByText(/active users/i)).toBeNull();
  });

  it('says so when there is nothing to show', async () => {
    fake.routes['/admin/insights/learning'] = data(30, { subjectAccuracy: [], cohorts: [] });
    renderPage(<LearningInsights days={30} />);
    expect(await screen.findByText('No marked answers in this period.')).toBeTruthy();
    expect(screen.getByText('No sign-ups in this period.')).toBeTruthy();
  });

  it('shows an error with a way to try again', async () => {
    fake.routes = {}; const user = userEvent.setup(); renderPage(<LearningInsights days={30} />);
    expect(await screen.findByRole('alert', {}, { timeout: 4000 })).toBeTruthy();
    fake.routes = { '/admin/insights/learning': data(30) };
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { name: 'Accuracy by subject' })).toBeTruthy();
  });

  it('has no serious accessibility violations', async () => {
    const { container } = renderPage(<LearningInsights days={30} />);
    await screen.findByRole('heading', { name: 'Accuracy by subject' });
    const result = await axe.run(container, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } });
    expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
  });
});
