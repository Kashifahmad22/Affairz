import { beforeEach, describe, expect, it, vi } from 'vitest';
import axe from 'axe-core';
import { fireEvent, screen, within } from '@testing-library/react';
import { fake } from '../../test/fakeApi';
import { renderPage } from '../../test/renderPage';

vi.mock('../../lib/api', async (importActual) => { const actual = await importActual<typeof import('../../lib/api')>(); return { ...actual, ...(await import('../../test/fakeApi')).makeFakeApi(actual.ApiError) }; });
vi.mock('../../lib/sound', async (importActual) => ({ ...(await importActual<typeof import('../../lib/sound')>()), playCorrect: vi.fn(), primeSound: vi.fn() }));
const { Study } = await import('../../pages/Study');

const t = (attempted: number, correct: number, wrong: number, over: Record<string, number> = {}) => ({ attempted, correct, wrong, skipped: 0, unscored: 0, points: 0, accuracy: 0, ...over });
const progress = (over: Record<string, unknown> = {}) => ({
  totals: t(31, 17, 7, { skipped: 5, unscored: 2 }), pyq: t(0, 0, 0), practice: t(0, 0, 0), repeats: 11,
  streak: { current: 3, best: 5, studiedToday: true }, today: '2026-12-21',
  days: [{ date: '2026-12-21', answered: 4, correct: 3 }, { date: '2026-12-20', answered: 2, correct: 1 }, { date: '2026-12-05', answered: 6, correct: 5 }], recent: [],
  bySubject: [t(12, 9, 3), t(10, 3, 7), t(3, 2, 1), t(4, 0, 4)].map((row, i) => ({ subject: ['Polity', 'Economy', 'Geography', 'Unclassified'][i], ...row })), ...over });
const open = () => renderPage(<Study />, '/study?tab=progress');
const account = () => screen.getByRole('heading', { name: 'Your answers (saved to your account)' }).closest('section')!;
const articles = [{ id: 'art1', headlineEn: 'Rail', summaryEn: 'S', importantFacts: ['F'], publishedAt: '2026-12-18T00:00:00.000Z', subjects: [{ subject: { id: 's1', nameEn: 'Polity' } }] }];

describe('My progress tab (account insights)', () => {
  beforeEach(() => { fake.reset(); localStorage.clear(); fake.routes = { '/news/study': articles, '/catalog/subjects': [], '/news/months': [], '/news/quiz': [] }; });

  it('asks a visitor to sign in, makes no progress request, and still shows device flashcards', async () => {
    open(); expect(await screen.findByRole('link', { name: 'Sign in' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Flashcards (this device only)' })).toBeTruthy();
    expect(fake.calls.some((c) => c.path.startsWith('/practice/progress'))).toBe(false);
  });
  it('shows a loading status while the account figures load', async () => {
    localStorage.setItem('affairz_token', 't'); fake.routes['/practice/progress'] = () => new Promise(() => {}); open();
    expect(await screen.findByRole('status', { name: 'Loading your progress' })).toBeTruthy();
  });
  it('on failure shows an alert with Try again, and the device flashcards still render', async () => {
    localStorage.setItem('affairz_token', 't'); open();
    expect((await screen.findByRole('alert')).textContent).toContain('Could not load your progress. Please try again.');
    expect(screen.getByRole('heading', { name: 'Flashcards (this device only)' })).toBeTruthy();
    fake.routes['/practice/progress'] = progress(); fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { name: 'Your answers (saved to your account)' })).toBeTruthy();
  });
  it('shows an empty state with no zeros or charts for a student with no saved answers', async () => {
    localStorage.setItem('affairz_token', 't'); fake.routes['/practice/progress'] = progress({ totals: t(0, 0, 0), repeats: 0, days: [], bySubject: [], streak: { current: 0, best: 0, studiedToday: false } }); open();
    expect(await screen.findByText(/No answers saved yet/)).toBeTruthy(); expect(screen.getByRole('link', { name: 'Practice' }).getAttribute('href')).toBe('/practice');
    expect(screen.queryByText(/scored answers/)).toBeNull(); expect(screen.queryByRole('heading', { name: 'Subjects' })).toBeNull();
  });
  it('shows saved, counted and scored answers with the counts behind the percentage', async () => {
    localStorage.setItem('affairz_token', 't'); fake.routes['/practice/progress'] = progress(); open();
    await screen.findByRole('heading', { name: 'Your answers (saved to your account)' });
    const text = account().textContent!;
    expect(text).toContain('42 answers saved · 31 counted'); expect(text).toContain('17 of 24 scored answers right (71%)'); expect(text).toContain('5 skipped · 2 without an answer key');
  });
  it('says "No scored answers yet" rather than 0% when nothing is scored', async () => {
    localStorage.setItem('affairz_token', 't'); fake.routes['/practice/progress'] = progress({ totals: t(3, 0, 0, { skipped: 3 }), repeats: 0, bySubject: [{ subject: 'Polity', ...t(3, 0, 0, { skipped: 3 }) }] }); open();
    await screen.findByRole('heading', { name: 'Your answers (saved to your account)' });
    expect(account().textContent).toContain('No scored answers yet.'); expect(account().textContent).not.toContain('0%');
  });
  it('judges a subject only from 5 scored answers, flags weak ones, and gives Unclassified no advice', async () => {
    localStorage.setItem('affairz_token', 't'); fake.routes['/practice/progress'] = progress(); open();
    const list = within((await screen.findByRole('heading', { name: 'Subjects' })).closest('section')!);
    const rows = list.getAllByRole('listitem').map((li) => li.textContent!);
    expect(rows.map((r) => r.split(/\d/)[0]!.trim())).toEqual(['Economy', 'Polity', 'Geography', 'Unclassified']);
    expect(rows[0]).toContain('3 of 10 scored answers right (30%)'); expect(rows[0]).toContain('Needs practice');
    expect(rows[1]).toContain('9 of 12 scored answers right (75%)'); expect(rows[1]).not.toContain('Needs practice');
    expect(rows[2]).toContain('Too few answers to judge (3 scored so far, 5 needed)'); expect(rows[2]).not.toContain('Needs practice');
    expect(rows[3]).not.toContain('Needs practice'); expect(rows[3]).not.toContain('Too few');
  });
  it('uses the singular for one scored answer in a subject', async () => {
    localStorage.setItem('affairz_token', 't'); fake.routes['/practice/progress'] = progress({ bySubject: [{ subject: 'Law', ...t(1, 0, 1) }] }); open();
    expect(await screen.findByText('0 of 1 scored answer right (0%)')).toBeTruthy();
  });
  it('shows active days over 7 and 30 days and the streak with its definition', async () => {
    localStorage.setItem('affairz_token', 't'); fake.routes['/practice/progress'] = progress(); open();
    const section = (await screen.findByRole('heading', { name: 'Consistency' })).closest('section')!;
    expect(section.textContent).toContain('Answered on 2 of the last 7 days · 3 of the last 30'); expect(section.textContent).toContain('Streak 3 days (best 5)');
    expect(section.textContent).toContain('days in a row on which you saved an answer');
  });
  it('says there were no answers in the last 30 days when every answer is older', async () => {
    localStorage.setItem('affairz_token', 't'); fake.routes['/practice/progress'] = progress({ days: [{ date: '2026-10-01', answered: 3, correct: 2 }], streak: { current: 0, best: 2, studiedToday: false } }); open();
    expect(await screen.findByText('No answers in the last 30 days.')).toBeTruthy();
  });
  it('uses no verdict wording, hides the bars from assistive technology, and has no axe violations', async () => {
    localStorage.setItem('affairz_token', 't'); fake.routes['/practice/progress'] = progress(); const { container } = open();
    await screen.findByRole('heading', { name: 'Consistency' });
    expect(container.textContent).not.toMatch(/improv|declin|better|worse|great|well done/i);
    for (const bar of screen.getByRole('heading', { name: 'Subjects' }).closest('section')!.querySelectorAll('.bg-chip')) expect(bar.getAttribute('aria-hidden')).toBe('true');
    expect((await axe.run(container, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } })).violations.map((v) => v.id)).toEqual([]);
  });
  it('shows a note only when the server says the history was cut short, and the note passes axe', async () => {
    localStorage.setItem('affairz_token', 't'); fake.routes['/practice/progress'] = progress(); const first = open();
    await screen.findByRole('heading', { name: 'Your answers (saved to your account)' });
    expect(screen.queryByTestId('progress-truncated')).toBeNull(); first.unmount();
    fake.routes['/practice/progress'] = progress({ truncated: true }); const { container } = open();
    const note = await screen.findByTestId('progress-truncated');
    expect(note.textContent).toBe('Your answer history is longer than we can read in full, so these figures use only your newest answers and may differ from your full history.');
    expect(account().textContent).toContain('answers saved');
    expect((await axe.run(container, { rules: { 'color-contrast': { enabled: false } } })).violations.map((v) => v.id)).toEqual([]);
  });
});
