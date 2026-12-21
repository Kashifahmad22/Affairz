import { beforeEach, describe, expect, it, vi } from 'vitest';
import axe from 'axe-core';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { fake } from '../test/fakeApi';
import { renderPage } from '../test/renderPage';

/**
 * B4.0 characterisation of the Study page as it behaves today (tabs, filters, flashcards, quiz, notes, progress, streak).
 * Written before any Study change so the B4.1 extraction can be proved to change nothing.
 */
vi.mock('../lib/api', async (importActual) => { const actual = await importActual<typeof import('../lib/api')>(); return { ...actual, ...(await import('../test/fakeApi')).makeFakeApi(actual.ApiError) }; });
vi.mock('../lib/sound', async (importActual) => ({ ...(await importActual<typeof import('../lib/sound')>()), playCorrect: vi.fn(), primeSound: vi.fn() }));
const { Study } = await import('./Study');

const articles = [
  { id: 'art1', headlineEn: 'Rail corridor approved', summaryEn: 'Summary one.', importantFacts: ['Cost is 10,000 crore', 'Runs through three districts'], publishedAt: '2026-12-18T00:00:00.000Z', subjects: [{ subject: { id: 'sub1', nameEn: 'Polity' } }] },
  { id: 'art2', headlineEn: 'Budget gap narrows', summaryEn: 'Summary two.', importantFacts: [], publishedAt: '2026-12-17T00:00:00.000Z', subjects: [{ subject: { id: 'sub2', nameEn: 'Economy' } }] },
];
const quiz = [{ id: 'qz1', questionEn: 'Which body approved it?', options: [{ label: 'A', textEn: 'Cabinet' }, { label: 'B', textEn: 'Lok Sabha' }], currentAffair: { id: 'art1', headlineEn: 'Rail corridor approved' } }];
const KEY = 'affairz_card_marks';
const marks = () => JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, string>;
const open = (path = '/study') => renderPage(<Study />, path);
const tabs = () => screen.getAllByRole('tab').map((tab) => tab.textContent);

// The card button is named by its visible text: the question side, or "Fact" once flipped.
const FLIP = /^(What do you remember about|Fact)/;

describe('Study (characterisation)', () => {
  beforeEach(() => {
    fake.reset(); localStorage.clear();
    fake.routes = {
      '/news/study': articles, '/catalog/subjects': [{ id: 'sub1', nameEn: 'Polity' }, { id: 'sub2', nameEn: 'Economy' }],
      '/news/months': [{ month: '2026-12', articles: 2, questions: 3 }], '/news/quiz': quiz,
      '/news/practice/qz1/check': (r: { init?: RequestInit }) => (JSON.parse(String(r.init?.body)).label === 'A' ? { correct: true, correctLabel: 'A', explanationEn: 'Cabinet approves.' } : { correct: false, correctLabel: 'A', explanationEn: 'Cabinet approves.' }),
    };
  });

  describe('page frame', () => {
    it('shows one heading, the six tabs in order, the flashcards tab selected by default and the device note', async () => {
      open();
      expect(screen.getAllByRole('heading', { level: 1 }).map((h) => h.textContent)).toEqual(['Study']);
      expect(tabs()).toEqual(['Flashcards', 'Quiz', 'Notes', 'My mistakes', 'Saved', 'My progress']);
      expect(screen.getByRole('tab', { name: 'Flashcards' }).getAttribute('aria-selected')).toBe('true');
      expect(screen.getByText(/Your flashcard progress is saved on this device/)).toBeTruthy();
      await screen.findByText(/cards known/);
    });

    it('opens the tab named in the address and switches tabs from the buttons', async () => {
      open('/study?tab=notes');
      expect(screen.getByRole('tab', { name: 'Notes' }).getAttribute('aria-selected')).toBe('true');
      expect(await screen.findByRole('heading', { name: 'Economy' })).toBeTruthy();
      fireEvent.click(screen.getByRole('tab', { name: 'My progress' }));
      expect(screen.getByRole('tab', { name: 'My progress' }).getAttribute('aria-selected')).toBe('true');
      expect(screen.getByRole('tab', { name: 'Notes' }).getAttribute('aria-selected')).toBe('false');
    });

    it('falls back to flashcards for an unknown tab', async () => {
      open('/study?tab=nonsense');
      expect(screen.getByRole('tab', { name: 'Flashcards' }).getAttribute('aria-selected')).toBe('true');
      await screen.findByText(/cards known/);
    });

    it('offers subject and month filters, hides the subject filter on My progress, and sends the filters with the request', async () => {
      open();
      await screen.findByText(/cards known/);
      expect(screen.getByLabelText('Subject')).toBeTruthy();
      await screen.findByRole('option', { name: 'December 2026' });
      fireEvent.change(screen.getByLabelText('Subject'), { target: { value: 'sub1' } });
      await waitFor(() => expect(fake.calls.some((c) => c.path.startsWith('/news/study?') && c.path.includes('subjectId=sub1'))).toBe(true));
      fireEvent.change(screen.getByLabelText('Month'), { target: { value: '2026-12' } });
      await waitFor(() => expect(fake.calls.some((c) => c.path.includes('subjectId=sub1') && c.path.includes('month=2026-12'))).toBe(true));
      fireEvent.click(screen.getByRole('tab', { name: 'My progress' }));
      expect(screen.queryByLabelText('Subject')).toBeNull();
      expect(screen.getByLabelText('Month')).toBeTruthy();
    });

    it('has no axe violations on the flashcards tab', async () => {
      const { container } = open();
      await screen.findByText(/cards known/);
      const result = await axe.run(container, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } });
      expect(result.violations.map((v) => v.id)).toEqual([]);
    });
  });

  describe('flashcards', () => {
    it('builds one card per key fact and one from the summary when an article has no facts', async () => {
      open();
      expect(await screen.findByText('0 of 3 cards known')).toBeTruthy();
      expect(screen.getByText('Card 1 of 3 · Polity')).toBeTruthy();
      expect(screen.getByRole('button', { name: FLIP }).textContent).toContain('Rail corridor approved (1 of 2)');
    });

    it('flips to the fact, then records known, remembers it on this device, counts the study day and moves on', async () => {
      open();
      await screen.findByText('Card 1 of 3 · Polity');
      fireEvent.click(screen.getByRole('button', { name: FLIP }));
      expect(screen.getByRole('button', { name: FLIP }).textContent).toContain('Cost is 10,000 crore');
      fireEvent.click(screen.getByRole('button', { name: 'I know this' }));
      expect(marks()).toEqual({ 'art1:0': 'known' });
      expect(localStorage.getItem('affairz_study_days')).toMatch(/\d{4}-\d{2}-\d{2}/);
      expect(await screen.findByText('Card 2 of 3 · Polity')).toBeTruthy();
      expect(screen.getByText('1 of 3 cards known')).toBeTruthy();
    });

    it('records "Practise again" and keeps the answer buttons hidden until the card is flipped', async () => {
      open();
      await screen.findByText('Card 1 of 3 · Polity');
      expect(screen.queryByRole('button', { name: 'I know this' })).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: FLIP }));
      fireEvent.click(screen.getByRole('button', { name: 'Practise again' }));
      expect(marks()).toEqual({ 'art1:0': 'again' });
    });

    it('puts known cards last, can hide them, and links to the full article', async () => {
      localStorage.setItem(KEY, JSON.stringify({ 'art1:0': 'known' }));
      open();
      expect(await screen.findByText('1 of 3 cards known')).toBeTruthy();
      expect(screen.getByText('Card 1 of 3 · Polity')).toBeTruthy();
      expect(screen.getByRole('button', { name: FLIP }).textContent).toContain('Rail corridor approved (2 of 2)');
      expect(screen.getByRole('link', { name: 'Open the full article' }).getAttribute('href')).toBe('/news/art1');
      fireEvent.click(screen.getByLabelText('Hide cards I know'));
      await screen.findByText('Card 1 of 2 · Polity');
    });

    it('ignores corrupt stored marks', async () => {
      localStorage.setItem(KEY, '{not json');
      open();
      expect(await screen.findByText('0 of 3 cards known')).toBeTruthy();
    });

    it('finishes the deck and starts again', async () => {
      open();
      for (let i = 0; i < 3; i += 1) {
        await screen.findByText(`Card ${i + 1} of 3`, { exact: false });
        fireEvent.click(screen.getByRole('button', { name: FLIP }));
        fireEvent.click(screen.getByRole('button', { name: 'I know this' }));
      }
      expect(await screen.findByText('Deck finished.')).toBeTruthy();
      expect(screen.getByText('3 cards reviewed this round.')).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: 'Start again' }));
      expect(await screen.findByText('Card 1 of 3', { exact: false })).toBeTruthy();
    });

    it('shows loading, empty and error states', async () => {
      fake.routes = { ...fake.routes, '/news/study': [] };
      const first = open();
      expect(screen.getByRole('status', { name: 'Loading' })).toBeTruthy();
      expect(await screen.findByText('Flashcards appear once current affairs are published.')).toBeTruthy();
      first.unmount();
      fake.routes = { ...fake.routes, '/news/study': () => { throw new Error('down'); } };
      open();
      expect((await screen.findByRole('alert')).textContent).toBe('Could not load flashcards. Please try again.');
    });
  });

  describe('quiz', () => {
    it('asks a question without the answer, checks the pick through the API, and shows the result and explanation only afterwards', async () => {
      open('/study?tab=quiz');
      expect(await screen.findByText('Which body approved it?')).toBeTruthy();
      expect(document.body.innerHTML).not.toMatch(/Cabinet approves|The answer is/);
      fireEvent.click(screen.getByRole('button', { name: /Lok Sabha/ }));
      expect(await screen.findByText(/Not quite\. The answer is A\./)).toBeTruthy();
      expect(screen.getByText(/Cabinet approves\./)).toBeTruthy();
      const check = fake.calls.find((c) => c.path === '/news/practice/qz1/check')!;
      expect(check.init?.method).toBe('POST'); expect(check.init?.body).toBe(JSON.stringify({ label: 'B' }));
      expect(fake.calls.some((c) => /attempts/.test(c.path))).toBe(false);
      expect(screen.getByRole('link', { name: /Read: Rail corridor approved/ }).getAttribute('href')).toBe('/news/art1');
    });

    it('scores a right answer, counts the study day, and ends with the score', async () => {
      open('/study?tab=quiz');
      fireEvent.click(await screen.findByRole('button', { name: /Cabinet/ }));
      expect(await screen.findByText(/Correct\./)).toBeTruthy();
      expect(localStorage.getItem('affairz_study_days')).toMatch(/\d{4}-\d{2}-\d{2}/);
      fireEvent.click(screen.getByRole('button', { name: /^(Next|See)/ }));
      expect(await screen.findByText('1 / 1')).toBeTruthy();
      expect(screen.getByRole('button', { name: 'New quiz' })).toBeTruthy();
    });

    it('shows empty and error states', async () => {
      fake.routes = { ...fake.routes, '/news/quiz': [] };
      const first = open('/study?tab=quiz');
      expect(await screen.findByText('No practice questions are published for this subject yet.')).toBeTruthy();
      first.unmount();
      fake.routes = { ...fake.routes, '/news/quiz': () => { throw new Error('down'); } };
      open('/study?tab=quiz');
      expect((await screen.findByRole('alert')).textContent).toBe('Could not load the quiz. Please try again.');
    });
  });

  describe('notes', () => {
    it('groups articles by subject alphabetically with their facts, and offers printing', async () => {
      open('/study?tab=notes');
      const headings = await screen.findAllByRole('heading', { level: 2 });
      expect(headings.map((h) => h.textContent)).toEqual(['Economy', 'Polity']);
      const polity = headings[1]!.closest('section')!;
      expect(within(polity).getByRole('link', { name: 'Rail corridor approved' }).getAttribute('href')).toBe('/news/art1');
      expect(within(polity).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Cost is 10,000 crore', 'Runs through three districts']);
      expect(screen.getByRole('button', { name: 'Print or save as PDF' })).toBeTruthy();
    });

    it('shows an empty state', async () => {
      fake.routes = { ...fake.routes, '/news/study': [] };
      open('/study?tab=notes');
      expect(await screen.findByText('Notes appear once current affairs are published.')).toBeTruthy();
    });
  });

  describe('my progress', () => {
    it('shows flashcard progress by subject from the marks on this device, weakest first, and names the subject to revise', async () => {
      localStorage.setItem(KEY, JSON.stringify({ 'art1:0': 'known', 'art1:1': 'again' }));
      open('/study?tab=progress');
      expect(await screen.findByText(/Revise first: Polity\./)).toBeTruthy();
      expect(screen.getByText(/Progress is saved on this device/)).toBeTruthy();
      const rows = screen.getAllByRole('heading', { level: 2 }).filter((h) => h.closest('div.card')).map((h) => h.closest('div.card')!.textContent);
      expect(rows[0]).toContain('Polity'); expect(rows[0]).toContain('1 known · 1 to practise · 0 new');
      expect(rows[1]).toContain('Economy'); expect(rows[1]).toContain('0 known · 0 to practise · 1 new');
    });

    it('says nothing is marked yet when no card is marked "Practise again"', async () => {
      open('/study?tab=progress');
      expect(await screen.findByText(/Nothing marked for more practice yet/)).toBeTruthy();
    });
  });

  describe('streak line', () => {
    it('starts with no streak, then counts a study day after a card is marked', async () => {
      open();
      expect(await screen.findByText('0-day streak')).toBeTruthy();
      expect(screen.getByText(/Study a card or quiz question to start one\./)).toBeTruthy();
      await screen.findByText('Card 1 of 3 · Polity');
      fireEvent.click(screen.getByRole('button', { name: FLIP }));
      fireEvent.click(screen.getByRole('button', { name: 'I know this' }));
      expect(await screen.findByText('1-day streak')).toBeTruthy();
      expect(screen.getByText(/You have studied today\./)).toBeTruthy();
    });

    it('uses the server streak when the student is signed in', async () => {
      localStorage.setItem('affairz_token', 'test-token');
      fake.routes = { ...fake.routes, '/practice/progress': { streak: { current: 4, best: 9, studiedToday: false }, totals: { attempted: 0 }, bySubject: [] } };
      open();
      expect(await screen.findByText('4-day streak')).toBeTruthy();
      expect(screen.getByText(/best 9/)).toBeTruthy();
      expect(screen.getByText(/Save an answer today to keep it going\./)).toBeTruthy();
    });
  });
});
