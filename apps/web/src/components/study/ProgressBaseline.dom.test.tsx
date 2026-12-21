import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import { fake } from '../../test/fakeApi';
import { renderPage } from '../../test/renderPage';

vi.mock('../../lib/api', async (importActual) => { const actual = await importActual<typeof import('../../lib/api')>(); return { ...actual, ...(await import('../../test/fakeApi')).makeFakeApi(actual.ApiError) }; });
vi.mock('../../lib/sound', async (importActual) => ({ ...(await importActual<typeof import('../../lib/sound')>()), playCorrect: vi.fn(), primeSound: vi.fn() }));
const { Study } = await import('../../pages/Study');
const { dayKey } = await import('../../lib/study');

/**
 * B5.0 characterisation of what the Study streak line and the "My progress" tab do today, before Progress Insights.
 * Several of these record behaviour that D5 deliberately changes in B5.2 (device streak shown to a signed-in student
 * while account progress loads or fails); those tests are marked and will be rewritten there, not deleted silently.
 */
const day = (offset: number) => { const d = new Date(`${dayKey()}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + offset); return d.toISOString().slice(0, 10); };
const deviceDays = () => localStorage.setItem('affairz_study_days', JSON.stringify([day(-2), day(-1), day(0)]));
const server = { streak: { current: 0, best: 5, studiedToday: false }, totals: { attempted: 50, correct: 30, wrong: 20 }, bySubject: [{ subject: 'Polity', attempted: 50, correct: 30, wrong: 20, accuracy: 60 }] };
const open = (path = '/study') => renderPage(<Study />, path);
const articles = [{ id: 'art1', headlineEn: 'Rail corridor approved', summaryEn: 'S', importantFacts: ['Fact one'], publishedAt: '2026-12-18T00:00:00.000Z', subjects: [{ subject: { id: 'sub1', nameEn: 'Polity' } }] }];

describe('Study streak line baseline', () => {
  beforeEach(() => { fake.reset(); localStorage.clear(); fake.routes = { '/news/study': articles, '/catalog/subjects': [], '/news/months': [], '/news/quiz': [] }; });

  it('visitor: shows the streak from this device\'s flashcard days and makes no progress request', async () => {
    deviceDays(); open();
    expect(await screen.findByText('3-day streak')).toBeTruthy(); expect(screen.getByText(/You have studied today\./)).toBeTruthy();
    expect(fake.calls.some((c) => c.path.startsWith('/practice/progress'))).toBe(false);
  });
  it('signed in and loaded: shows the account streak, ignoring device days; zero-streak wording mentions a card or quiz question', async () => {
    deviceDays(); localStorage.setItem('affairz_token', 't'); fake.routes['/practice/progress'] = server; open();
    expect(await screen.findByText('0-day streak')).toBeTruthy(); expect(screen.getByText(/best 5/)).toBeTruthy();
    expect(screen.getByText(/Study a card or quiz question to start one\./)).toBeTruthy();
    expect(screen.queryByText('3-day streak')).toBeNull();
  });
  it('D5 TARGET (current behaviour): signed in while account progress is loading, the device streak is shown', async () => {
    deviceDays(); localStorage.setItem('affairz_token', 't'); fake.routes['/practice/progress'] = () => new Promise(() => {}); open();
    expect(await screen.findByText('3-day streak')).toBeTruthy();
  });
  it('D5 TARGET (current behaviour): signed in and the progress request fails, the device streak is shown', async () => {
    deviceDays(); localStorage.setItem('affairz_token', 't'); open();   // no route registered for /practice/progress: the fake answers 404
    await waitFor(() => expect(fake.calls.some((c) => c.path.startsWith('/practice/progress'))).toBe(true));
    expect(await screen.findByText('3-day streak')).toBeTruthy();
  });
});

describe('My progress tab baseline', () => {
  beforeEach(() => { fake.reset(); localStorage.clear(); fake.routes = { '/news/study': articles, '/catalog/subjects': [], '/news/months': [], '/news/quiz': [] }; });

  it('shows only this device\'s flashcard progress, even when the account has answers', async () => {
    localStorage.setItem('affairz_token', 't'); fake.routes['/practice/progress'] = server;
    localStorage.setItem('affairz_card_marks', JSON.stringify({ 'art1:0': 'again' }));
    open('/study?tab=progress');
    expect(await screen.findByText(/Revise first: Polity\./)).toBeTruthy(); expect(screen.getByText(/Progress is saved on this device/)).toBeTruthy();
    const panel = screen.getByRole('tabpanel').textContent ?? '';
    expect(panel).not.toContain('50'); expect(panel).not.toContain('60%'); expect(panel).not.toMatch(/accuracy/i);
    expect(fake.calls.filter((c) => c.path.startsWith('/practice/progress'))).toHaveLength(1);   // only the streak line asks for it
  });
  it('shows the empty message when there are no flashcards to count', async () => {
    fake.routes['/news/study'] = []; open('/study?tab=progress');
    expect(await screen.findByText('Progress appears once you study some flashcards.')).toBeTruthy();
  });
});
