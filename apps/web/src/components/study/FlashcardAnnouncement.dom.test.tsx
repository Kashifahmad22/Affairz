import { beforeEach, describe, expect, it, vi } from 'vitest';
import axe from 'axe-core';
import { act, fireEvent, screen } from '@testing-library/react';
import { fake } from '../../test/fakeApi';
import { renderPage } from '../../test/renderPage';

vi.mock('../../lib/api', async (importActual) => { const actual = await importActual<typeof import('../../lib/api')>(); return { ...actual, ...(await import('../../test/fakeApi')).makeFakeApi(actual.ApiError) }; });
vi.mock('../../lib/sound', async (importActual) => ({ ...(await importActual<typeof import('../../lib/sound')>()), playCorrect: vi.fn(), primeSound: vi.fn() }));
const { Study } = await import('../../pages/Study');

const FACT = 'Cost is 12,000 crore';
const articles = [{ id: 'art1', headlineEn: 'Rail corridor approved', summaryEn: 'S', importantFacts: [FACT], publishedAt: '2026-12-18T00:00:00.000Z', subjects: [{ subject: { id: 'sub1', nameEn: 'Polity' } }] }];
const card = () => screen.getByRole('button', { name: /^(What do you remember about|Fact)/ });
const status = () => card().nextElementSibling as HTMLElement; // the hidden status sits right after the card button

describe('Flashcards: flip announcement', () => {
  beforeEach(() => { fake.reset(); localStorage.clear(); fake.routes = { '/news/study': articles, '/catalog/subjects': [], '/news/months': [] }; });

  it('names the card from its visible text, with no separate label', async () => {
    renderPage(<Study />, '/study'); await screen.findByText('Card 1 of 1 · Polity');
    expect(card().hasAttribute('aria-label')).toBe(false);
    expect(screen.queryByRole('button', { name: 'Flip card' })).toBeNull();
    expect(card().textContent).toContain('Rail corridor approved'); expect(card().textContent).toContain('Tap to reveal');
  });
  it('announces only the state, never the card content, so the content is read once', async () => {
    renderPage(<Study />, '/study'); await screen.findByText('Card 1 of 1 · Polity');
    expect(status().textContent).toBe('');
    fireEvent.click(card());
    expect(status().textContent).toBe('Fact shown.');
    expect(card().getAttribute('aria-label')).toBeNull(); expect(card().textContent).toContain(FACT);
    expect(screen.getAllByText(FACT, { exact: false })).toHaveLength(1);
    expect(status().textContent).not.toContain('crore'); expect(status().textContent).not.toContain('Rail corridor');
    fireEvent.click(card());
    expect(status().textContent).toBe('Question shown.');
    expect(screen.getAllByText('Rail corridor approved', { exact: false })).toHaveLength(1);
  });
  it('clears the announcement shortly after, and has no axe violations on either side', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const { container } = renderPage(<Study />, '/study'); await screen.findByText('Card 1 of 1 · Polity');
      const rules = { 'color-contrast': { enabled: false }, region: { enabled: false } } as const;
      expect((await axe.run(container, { rules })).violations.map((v) => v.id)).toEqual([]);
      fireEvent.click(card()); expect(status().textContent).toBe('Fact shown.');
      expect((await axe.run(container, { rules })).violations.map((v) => v.id)).toEqual([]);
      await act(async () => { vi.advanceTimersByTime(2000); });
      expect(status().textContent).toBe('');
    } finally { vi.useRealTimers(); }
  });
});
