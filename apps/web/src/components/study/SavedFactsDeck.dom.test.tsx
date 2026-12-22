import { beforeEach, describe, expect, it, vi } from 'vitest';
import axe from 'axe-core';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { fake } from '../../test/fakeApi';
import { renderPage } from '../../test/renderPage';

vi.mock('../../lib/api', async (importActual) => { const actual = await importActual<typeof import('../../lib/api')>(); return { ...actual, ...(await import('../../test/fakeApi')).makeFakeApi(actual.ApiError) }; });
vi.mock('../../lib/sound', async (importActual) => ({ ...(await importActual<typeof import('../../lib/sound')>()), playCorrect: vi.fn(), primeSound: vi.fn() }));
const { Study } = await import('../../pages/Study');

const articles = [{ id: 'art1', headlineEn: 'Rail corridor approved', summaryEn: 'S', importantFacts: ['Cost is 12,000 crore', 'Runs through three districts'], publishedAt: '2026-12-18T00:00:00.000Z', subjects: [{ subject: { id: 'sub1', nameEn: 'Polity' } }] }];
const stored = (text: string, index = 0) => ({ articleId: 'art1', index, headline: 'Rail corridor approved', subject: 'Polity', text, savedAt: '2026-12-01T00:00:00.000Z' });
const open = () => renderPage(<Study />, '/study');
const showSaved = async () => { fireEvent.click(await screen.findByRole('button', { name: /Saved facts \(/ })); };

// The card button is named by its visible text: the question side, or "Fact" once flipped.
const FLIP = /^(What do you remember about|Fact)/;

describe('Flashcards: Saved facts scope', () => {
  beforeEach(() => { fake.reset(); localStorage.clear(); fake.routes = { '/news/study': articles, '/catalog/subjects': [], '/news/months': [] }; });

  it('keeps All facts as the starting deck, with the scope switch showing how many are saved', async () => {
    localStorage.setItem('affairz_saved_facts', JSON.stringify([stored('Cost is 10,000 crore')])); open();
    expect(await screen.findByText(/cards known/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'All facts' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'Saved facts (1)' }).getAttribute('aria-pressed')).toBe('false');
  });
  it('shows the empty message when nothing is saved', async () => { open(); await showSaved(); expect(await screen.findByText(/No saved facts yet\. Use Add to revision/)).toBeTruthy(); });
  it('builds the deck from saved facts only, showing the saved text and noting that the article changed', async () => {
    localStorage.setItem('affairz_saved_facts', JSON.stringify([stored('Cost is 10,000 crore')])); open(); await showSaved();
    expect(await screen.findByText('Card 1 of 1 · Polity')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: FLIP }));
    expect(screen.getByText('Cost is 10,000 crore')).toBeTruthy(); expect(screen.queryByText('Cost is 12,000 crore')).toBeNull();
    expect((await screen.findByRole('note')).textContent).toContain('has changed since');
    expect(screen.getByRole('link', { name: 'Open the full article' }).getAttribute('href')).toBe('/news/art1');
    expect(screen.getByText(/kept on this device/)).toBeTruthy();
  });
  it('shows no change note when the saved text still matches, and has no axe violations', async () => {
    localStorage.setItem('affairz_saved_facts', JSON.stringify([stored('Cost is 12,000 crore')])); const { container } = open(); await showSaved();
    await screen.findByText('Card 1 of 1 · Polity'); expect(screen.queryByRole('note')).toBeNull();
    expect((await axe.run(container, { rules: { 'color-contrast': { enabled: false } } })).violations.map((v) => v.id)).toEqual([]);
  });
  it('uses the same known / again marks as the all-facts deck', async () => {
    localStorage.setItem('affairz_saved_facts', JSON.stringify([stored('Cost is 12,000 crore')])); open(); await showSaved();
    fireEvent.click(await screen.findByRole('button', { name: FLIP })); fireEvent.click(screen.getByRole('button', { name: 'I know this' }));
    expect(JSON.parse(localStorage.getItem('affairz_card_marks')!)).toEqual({ 'art1:0': 'known' });
  });
  it('removes a fact from the deck and from storage', async () => {
    localStorage.setItem('affairz_saved_facts', JSON.stringify([stored('Cost is 12,000 crore')])); open(); await showSaved();
    fireEvent.click(await screen.findByRole('button', { name: 'Remove from saved facts' }));
    expect(await screen.findByText(/No saved facts yet/)).toBeTruthy(); expect(localStorage.getItem('affairz_saved_facts')).toBe('[]');
    expect(screen.getByRole('button', { name: 'Saved facts (0)' })).toBeTruthy();
  });
  it('still works from stored text when the articles fail to load', async () => {
    fake.routes['/news/study'] = () => { throw new Error('boom'); }; localStorage.setItem('affairz_saved_facts', JSON.stringify([stored('Cost is 12,000 crore')])); open(); await showSaved();
    expect(await screen.findByText('Card 1 of 1 · Polity')).toBeTruthy(); expect(screen.queryByText(/Could not load flashcards/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'All facts' })); await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Could not load flashcards'));
  });
});
