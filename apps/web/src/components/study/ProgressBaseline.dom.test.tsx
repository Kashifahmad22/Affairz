import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import { fake } from '../../test/fakeApi';
import { renderPage } from '../../test/renderPage';

vi.mock('../../lib/api', async (importActual) => { const actual = await importActual<typeof import('../../lib/api')>(); return { ...actual, ...(await import('../../test/fakeApi')).makeFakeApi(actual.ApiError) }; });
vi.mock('../../lib/sound', async (importActual) => ({ ...(await importActual<typeof import('../../lib/sound')>()), playCorrect: vi.fn(), primeSound: vi.fn() }));
const { Study } = await import('../../pages/Study');
const { dayKey } = await import('../../lib/study');

/**
 * B5.0 characterisation of the Study streak line and the "My progress" tab, updated in B5.2 where D5 deliberately changed them:
 * a signed-in student never sees device streak data (loading shows no number, failure hides the line) and the tab now shows
 * account figures from saved answers apart from the flashcard progress kept on this device.
 */
const day = (offset: number) => { const d = new Date(`${dayKey()}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + offset); return d.toISOString().slice(0, 10); };
const deviceDays = () => localStorage.setItem('affairz_study_days', JSON.stringify([day(-2), day(-1), day(0)]));
const tally = (attempted: number, correct: number, wrong: number) => ({ attempted, correct, wrong, skipped: 0, unscored: 0, points: 0, accuracy: 0 });
const server = { streak: { current: 0, best: 5, studiedToday: false }, totals: tally(50, 30, 20), pyq: tally(0, 0, 0), practice: tally(50, 30, 20), repeats: 3, today: '2026-12-21', days: [], recent: [], bySubject: [{ subject: 'Polity', ...tally(50, 30, 20) }] };
const open = (path = '/study') => renderPage(<Study />, path);
const articles = [{ id: 'art1', headlineEn: 'Rail corridor approved', summaryEn: 'S', importantFacts: ['Fact one'], publishedAt: '2026-12-18T00:00:00.000Z', subjects: [{ subject: { id: 'sub1', nameEn: 'Polity' } }] }];

describe('Study streak line baseline', () => {
  beforeEach(() => { fake.reset(); localStorage.clear(); fake.routes = { '/news/study': articles, '/catalog/subjects': [], '/news/months': [], '/news/quiz': [] }; });

  it('visitor: shows the streak from this device\'s flashcard days and makes no progress request', async () => {
    deviceDays(); open();
    expect(await screen.findByText('3-day streak')).toBeTruthy(); expect(screen.getByText(/You have studied today\./)).toBeTruthy();
    expect(fake.calls.some((c) => c.path.startsWith('/practice/progress'))).toBe(false);
  });
  it('signed in and loaded: shows the account streak, ignoring device days, with wording about saved answers', async () => {
    deviceDays(); localStorage.setItem('affairz_token', 't'); fake.routes['/practice/progress'] = server; open();
    expect(await screen.findByText('0-day streak')).toBeTruthy(); expect(screen.getByText(/best 5/)).toBeTruthy();
    expect(screen.getByText(/Save an answer to a question to start a streak\./)).toBeTruthy();
    expect(screen.queryByText('3-day streak')).toBeNull(); expect(screen.getByText('0-day streak').closest('p')!.textContent).not.toContain('on this device');
    expect(screen.queryByText(/Study a card or quiz question/)).toBeNull();
  });
  it('D5: visitors see a device streak labelled as such', async () => {
    deviceDays(); open();
    const line = (await screen.findByText('3-day streak')).closest('p')!; expect(line.textContent).toContain('on this device');
  });
  it('D5: signed in while account progress is loading, no streak number and no device data is shown', async () => {
    deviceDays(); localStorage.setItem('affairz_token', 't'); fake.routes['/practice/progress'] = () => new Promise(() => {}); open();
    expect(await screen.findByText('Loading your streak…')).toBeTruthy();
    expect(screen.queryByText(/day streak/)).toBeNull(); expect(screen.queryByText(/studied today/)).toBeNull();
  });
  it('D5: signed in and the progress request fails, the streak line is left out and device data is not shown', async () => {
    deviceDays(); localStorage.setItem('affairz_token', 't'); open();   // no route registered for /practice/progress: the fake answers 404
    await waitFor(() => expect(screen.queryByText('Loading your streak…')).toBeNull());
    expect(fake.calls.some((c) => c.path.startsWith('/practice/progress'))).toBe(true);
    expect(screen.queryByText(/day streak/)).toBeNull(); expect(screen.queryByText(/Study today|studied today/)).toBeNull();
  });
  it('D5: device study days never change a signed-in figure', async () => {
    localStorage.setItem('affairz_token', 't'); fake.routes['/practice/progress'] = { ...server, streak: { current: 2, best: 2, studiedToday: true } };
    deviceDays(); const { unmount } = open(); expect(await screen.findByText('2-day streak')).toBeTruthy(); unmount();
    localStorage.removeItem('affairz_study_days'); open(); expect(await screen.findByText('2-day streak')).toBeTruthy();
  });
});

describe('My progress tab baseline', () => {
  beforeEach(() => { fake.reset(); localStorage.clear(); fake.routes = { '/news/study': articles, '/catalog/subjects': [], '/news/months': [], '/news/quiz': [] }; });

  it('keeps flashcard progress under its own device-only heading, apart from the account figures', async () => {
    localStorage.setItem('affairz_token', 't'); fake.routes['/practice/progress'] = server;
    localStorage.setItem('affairz_card_marks', JSON.stringify({ 'art1:0': 'again' }));
    open('/study?tab=progress');
    expect(await screen.findByText(/Revise first: Polity\./)).toBeTruthy();
    const device = screen.getByRole('heading', { name: 'Flashcards (this device only)' }).closest('section')!;
    expect(device.textContent).toContain('Progress is saved on this device'); expect(device.textContent).not.toContain('50'); expect(device.textContent).not.toMatch(/scored answers/);
    expect(fake.calls.filter((c) => c.path.startsWith('/practice/progress'))).toHaveLength(1);   // the streak line and this tab share one request
  });
  it('shows the empty message when there are no flashcards to count', async () => {
    fake.routes['/news/study'] = []; open('/study?tab=progress');
    expect(await screen.findByText('Progress appears once you study some flashcards.')).toBeTruthy();
  });
});
