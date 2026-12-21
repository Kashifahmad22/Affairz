import { beforeEach, describe, expect, it, vi } from 'vitest';
import axe from 'axe-core';
import { screen } from '@testing-library/react';
import { fake } from '../../test/fakeApi';
import { renderPage } from '../../test/renderPage';

vi.mock('../../lib/api', async (importActual) => { const actual = await importActual<typeof import('../../lib/api')>(); return { ...actual, ...(await import('../../test/fakeApi')).makeFakeApi(actual.ApiError) }; });
vi.mock('../../lib/sound', async (importActual) => ({ ...(await importActual<typeof import('../../lib/sound')>()), playCorrect: vi.fn(), primeSound: vi.fn() }));
const { Study } = await import('../../pages/Study');

const t = (attempted: number, correct: number, wrong: number) => ({ attempted, correct, wrong, skipped: 0, unscored: 0, points: 0, accuracy: 0 });
const row = (subject: string, correct: number, wrong: number) => ({ subject, ...t(correct + wrong, correct, wrong) });
const progress = (days: { date: string; answered: number; correct: number }[], bySubject = [row('Polity', 9, 3)]) => ({ totals: t(12, 9, 3), pyq: t(0, 0, 0), practice: t(12, 9, 3), repeats: 0, streak: { current: 1, best: 1, studiedToday: true }, today: '2026-12-21', days, recent: [], bySubject });
const mistake = (id: string) => ({ kind: 'PYQ', outcome: 'wrong', lastAttemptAt: '2026-12-20T00:00:00.000Z', wrongCount: 1, attemptCount: 1, question: { id } });
const page = (items: ReturnType<typeof mistake>[], over: Record<string, unknown> = {}) => ({ total: items.length, items, nextCursor: null, truncated: false, ...over });
const open = () => renderPage(<Study />, '/study?tab=progress');
const weeks = () => screen.getByRole('heading', { name: 'Last 7 days and the 7 days before' }).closest('section')!;
const next = () => screen.queryByRole('heading', { name: 'Next' })?.closest('section') ?? null;
const BOTH = [{ date: '2026-12-10', answered: 10, correct: 5 }, { date: '2026-12-20', answered: 13, correct: 8 }];

describe('My progress: last 7 days against the 7 days before', () => {
  beforeEach(() => { fake.reset(); localStorage.clear(); localStorage.setItem('affairz_token', 't'); fake.routes = { '/news/study': [], '/catalog/subjects': [], '/news/months': [], '/news/quiz': [] }; });

  it('shows both weeks as counts with the retries note, and no verdict, when each has at least 10 answers', async () => {
    fake.routes['/practice/progress'] = progress(BOTH); open();
    await screen.findByRole('heading', { name: 'Last 7 days and the 7 days before' });
    expect(weeks().textContent).toContain('Last 7 days8 of 13 answers right (62%)');
    expect(weeks().textContent).toContain('The 7 days before5 of 10 answers right (50%)');
    expect(weeks().textContent).toContain('This counts every answer you saved, including retries.');
    expect(weeks().textContent).not.toMatch(/improv|declin|better|worse|up |down |increase|decrease/i);
  });
  it('compares at exactly 10 answers in each week but not at 9 in either', async () => {
    fake.routes['/practice/progress'] = progress([{ date: '2026-12-08', answered: 10, correct: 1 }, { date: '2026-12-15', answered: 10, correct: 1 }]); const { unmount } = open();
    await screen.findByText(/Last 7 days/, { selector: 'dt' }); unmount();
    fake.routes['/practice/progress'] = progress([{ date: '2026-12-08', answered: 9, correct: 1 }, { date: '2026-12-15', answered: 10, correct: 1 }]); open();
    expect(await screen.findByText(/Not enough answers in one of the two weeks to compare \(each week needs 10\)\./)).toBeTruthy();
    expect(screen.queryByText('The 7 days before', { selector: 'dt' })).toBeNull();
  });
  it('shows the not-enough line, never counts, for a student who answered only this week', async () => {
    fake.routes['/practice/progress'] = progress([{ date: '2026-12-20', answered: 30, correct: 20 }]); open();
    expect(await screen.findByText(/Not enough answers in one of the two weeks/)).toBeTruthy(); expect(weeks().textContent).not.toContain('30');
  });
  it('counts answers on the last day of each window in that window', async () => {
    fake.routes['/practice/progress'] = progress([{ date: '2026-12-15', answered: 10, correct: 10 }, { date: '2026-12-14', answered: 10, correct: 0 }]); open();
    await screen.findByText('Last 7 days', { selector: 'dt' });
    expect(weeks().textContent).toContain('10 of 10 answers right (100%)'); expect(weeks().textContent).toContain('0 of 10 answers right (0%)');
  });
});

describe('My progress: Next', () => {
  beforeEach(() => { fake.reset(); localStorage.clear(); localStorage.setItem('affairz_token', 't'); fake.routes = { '/news/study': [], '/catalog/subjects': [{ id: 'sub-econ', nameEn: 'Economy' }], '/news/months': [], '/news/quiz': [], '/practice/mistakes': page([]) }; });

  it('suggests the weakest subject with the same practice link as Today, using the counts', async () => {
    fake.routes['/practice/progress'] = progress([], [row('Polity', 9, 3), row('Economy', 3, 7)]); open();
    const section = await screen.findByRole('heading', { name: 'Next' }).then((h) => h.closest('section')!);
    expect(section.textContent).toContain('Economy is your weakest subject (3 of 10 scored answers right).');
    expect(screen.getByRole('link', { name: 'Practise Economy' }).getAttribute('href')).toBe('/practice?source=MIXED&count=10&subjectId=sub-econ');
  });
  it('falls back to a mixed set when the subject name is not unique, and ignores Unclassified and subjects with too few answers', async () => {
    fake.routes['/catalog/subjects'] = [{ id: 'a', nameEn: 'Economy' }, { id: 'b', nameEn: 'Economy' }];
    fake.routes['/practice/progress'] = progress([], [row('Economy', 3, 7), row('Unclassified', 0, 9), row('Law', 0, 4)]); open();
    expect((await screen.findByRole('link', { name: 'Practise Economy' })).getAttribute('href')).toBe('/practice?source=MIXED&count=10');
    expect(screen.queryByText(/Unclassified is your/)).toBeNull(); expect(screen.queryByText(/Law is your/)).toBeNull();
  });
  it('links to open mistakes with the same count rules as the revision strip', async () => {
    fake.routes['/practice/progress'] = progress([]); fake.routes['/practice/mistakes'] = page([mistake('q1'), mistake('q2')]); open();
    expect((await screen.findByRole('link', { name: 'Revise mistakes' })).getAttribute('href')).toBe('/study?tab=mistakes');
    expect(next()!.textContent).toContain('2 mistakes to revise.'); expect(next()!.textContent).not.toContain('weakest subject');
  });
  it('uses the server total when there are more pages, and leaves out mistakes cleared on this device', async () => {
    fake.routes['/practice/progress'] = progress([]); fake.routes['/practice/mistakes'] = page([mistake('q1')], { total: 40, nextCursor: 'c' }); const { unmount } = open();
    expect(await screen.findByText(/40 mistakes to revise\./)).toBeTruthy(); unmount();
    localStorage.setItem('affairz_revised_mistakes', JSON.stringify({ 'PYQ:q1': '2026-12-21T00:00:00.000Z' }));
    fake.routes['/practice/mistakes'] = page([mistake('q1'), mistake('q2')]); open();
    expect(await screen.findByText(/1 mistake to revise\./)).toBeTruthy();
  });
  it('shows no Next section when nothing applies or the mistakes request failed, and no mistakes line on failure', async () => {
    fake.routes['/practice/progress'] = progress([]); delete fake.routes['/practice/mistakes']; open();
    await screen.findByRole('heading', { name: 'Consistency' });
    await vi.waitFor(() => expect(fake.calls.some((c) => c.path.startsWith('/practice/mistakes'))).toBe(true));
    expect(next()).toBeNull();
  });
  it('has no axe violations with all of the new sections showing', async () => {
    fake.routes['/practice/progress'] = progress(BOTH, [row('Economy', 3, 7)]); fake.routes['/practice/mistakes'] = page([mistake('q1')]); const { container } = open();
    await screen.findByRole('link', { name: 'Revise mistakes' });
    expect((await axe.run(container, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } })).violations.map((v) => v.id)).toEqual([]);
  });
});
