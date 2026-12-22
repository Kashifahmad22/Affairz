import { beforeEach, describe, expect, it, vi } from 'vitest';
import axe from 'axe-core';
import userEvent from '@testing-library/user-event';
import { screen } from '@testing-library/react';
import { useLocation } from 'react-router-dom';
import { fake } from '../test/fakeApi';
import { renderPage } from '../test/renderPage';

vi.mock('../lib/api', async (importActual) => { const actual = await importActual<typeof import('../lib/api')>(); return { ...actual, ...(await import('../test/fakeApi')).makeFakeApi(actual.ApiError) }; });
vi.mock('../lib/sound', async (importActual) => ({ ...(await importActual<typeof import('../lib/sound')>()), playCorrect: vi.fn(), primeSound: vi.fn() }));
const { Study } = await import('./Study');

const Url = () => { const l = useLocation(); return <output data-testid="url">{l.pathname + l.search}</output>; };
const open = (path = '/study') => renderPage(<><Study /><Url /></>, path);
const url = () => screen.getByTestId('url').textContent;
const tab = (name: string) => screen.getByRole('tab', { name });
const NAMES = ['Flashcards', 'Quiz', 'Notes', 'My mistakes', 'Saved', 'My progress'];

describe('Study tabs: keyboard and ARIA', () => {
  beforeEach(() => { fake.reset(); localStorage.clear(); fake.routes = { '/news/study': [], '/catalog/subjects': [], '/news/months': [], '/news/quiz': [] }; });

  it('has a named tablist where only the selected tab is a Tab stop', () => {
    open('/study?tab=notes');
    expect(screen.getByRole('tablist', { name: 'Study sections' })).toBeTruthy();
    expect(screen.getAllByRole('tab').map((t) => [t.textContent, t.getAttribute('tabindex')])).toEqual(NAMES.map((n) => [n, n === 'Notes' ? '0' : '-1']));
  });
  it('mounts one tabpanel labelled by the selected tab, which alone has aria-controls', () => {
    open('/study?tab=quiz');
    const panels = screen.getAllByRole('tabpanel'); expect(panels).toHaveLength(1);
    expect(panels[0].getAttribute('aria-labelledby')).toBe(tab('Quiz').id);
    expect(tab('Quiz').getAttribute('aria-controls')).toBe(panels[0].id);
    for (const name of NAMES.filter((n) => n !== 'Quiz')) expect(tab(name).hasAttribute('aria-controls')).toBe(false);
    for (const t of screen.getAllByRole('tab')) expect(t.id).toBeTruthy();
  });
  it('moves focus with Left, Right, Home and End, wrapping at the ends, without selecting', async () => {
    const user = userEvent.setup(); open();
    tab('Flashcards').focus();
    await user.keyboard('{ArrowRight}'); expect(document.activeElement).toBe(tab('Quiz'));
    await user.keyboard('{End}'); expect(document.activeElement).toBe(tab('My progress'));
    await user.keyboard('{ArrowRight}'); expect(document.activeElement).toBe(tab('Flashcards'));
    await user.keyboard('{ArrowLeft}'); expect(document.activeElement).toBe(tab('My progress'));
    await user.keyboard('{Home}'); expect(document.activeElement).toBe(tab('Flashcards'));
    expect(tab('Flashcards').getAttribute('aria-selected')).toBe('true'); expect(url()).toBe('/study');
  });
  it('selects the focused tab only on Enter or Space and updates the URL, keeping other parameters', async () => {
    const user = userEvent.setup(); open('/study?month=2026-12&subjectId=sub1');
    tab('Flashcards').focus(); await user.keyboard('{ArrowRight}{ArrowRight}');
    expect(tab('Notes').getAttribute('aria-selected')).toBe('false');
    await user.keyboard('{Enter}');
    expect(tab('Notes').getAttribute('aria-selected')).toBe('true'); expect(url()).toContain('tab=notes'); expect(url()).toContain('month=2026-12'); expect(url()).toContain('subjectId=sub1');
    expect(tab('Notes').getAttribute('tabindex')).toBe('0'); expect(tab('Flashcards').getAttribute('tabindex')).toBe('-1');
    await user.keyboard('{ArrowRight}{ }'); expect(tab('My mistakes').getAttribute('aria-selected')).toBe('true');
  });
  it('makes no request for a tab that focus only passed over', async () => {
    const user = userEvent.setup(); open(); await screen.findByText(/Flashcards appear once/);
    const before = fake.calls.length; tab('Flashcards').focus();
    await user.keyboard('{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}');
    expect(fake.calls.length).toBe(before); expect(screen.getAllByRole('tabpanel')).toHaveLength(1);
  });
  it('still follows the address, falls back to Flashcards, and has no axe violations', async () => {
    const { container, unmount } = open('/study?tab=nonsense'); expect(tab('Flashcards').getAttribute('aria-selected')).toBe('true');
    expect((await axe.run(container, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } })).violations.map((v) => v.id)).toEqual([]);
    unmount(); open('/study?tab=saved'); expect(tab('Saved').getAttribute('aria-selected')).toBe('true');
  });
});
