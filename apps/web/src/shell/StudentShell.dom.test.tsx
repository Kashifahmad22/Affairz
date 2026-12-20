import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import axe from 'axe-core';
import { MemoryRouter } from 'react-router-dom';
import { StudentShell } from './StudentShell';
import { studentDestinations } from '../components/Layout';
import { translations } from '../i18n';

const t = translations.en;
const { main, more } = studentDestinations(t);
const shell = (path = '/', extra = {}) => render(<MemoryRouter initialEntries={[path]}><StudentShell destinations={main} moreDestinations={more} actions={<a href="/login">Sign in</a>} {...extra}><h1>Page</h1><p>Body</p></StudentShell></MemoryRouter>);

describe('student destinations (labels and URLs are pinned: the shell must not rename or move anything)', () => {
  it('keeps the five bottom tabs and their order', () => {
    expect(main.map((d) => [d.to, d.label, d.short ?? d.label])).toEqual([
      ['/', 'Home', 'Home'], ['/news', 'Current Affairs', 'News'], ['/pyqs', 'PYQs', 'PYQs'], ['/practice', 'Practice', 'Practice'], ['/study', 'Study', 'Study'],
    ]);
  });
  it('keeps Patterns as a top-menu extra', () => { expect(more.map((d) => [d.to, d.label])).toEqual([['/patterns', 'Patterns']]); });
  it('is English only', () => {
    for (const d of [...main, ...more]) expect(d.label).not.toMatch(/[\u0900-\u097F]/);
  });
});

describe('StudentShell', () => {
  it('has a skip link to the main region and puts the page in <main id="content">', () => {
    shell();
    expect(screen.getByRole('link', { name: 'Skip to content' }).getAttribute('href')).toBe('#content');
    const main_ = screen.getByRole('main');
    expect(main_.id).toBe('content');
    expect(within(main_).getByRole('heading', { name: 'Page' })).toBeTruthy();
  });
  it('renders the same destinations in the top menu and the bottom tabs, both landmarks named Main', () => {
    shell();
    const navs = screen.getAllByRole('navigation', { name: 'Main' });
    expect(navs).toHaveLength(2);
    const top = within(navs[0]!).getAllByRole('link').map((a) => [a.textContent, a.getAttribute('href')]);
    expect(top).toEqual([['Home', '/'], ['Current Affairs', '/news'], ['PYQs', '/pyqs'], ['Practice', '/practice'], ['Study', '/study'], ['Patterns', '/patterns']]);
    const bottom = within(navs[1]!).getAllByRole('link').map((a) => [a.textContent, a.getAttribute('href')]);
    expect(bottom).toEqual([['Home', '/'], ['News', '/news'], ['PYQs', '/pyqs'], ['Practice', '/practice'], ['Study', '/study']]);
  });
  it('marks the current destination, and Home only on the exact path', () => {
    shell('/news');
    for (const nav of screen.getAllByRole('navigation', { name: 'Main' })) {
      expect(within(nav).getByRole('link', { name: /Current Affairs|News/ }).getAttribute('aria-current')).toBe('page');
      expect(within(nav).getByRole('link', { name: 'Home' }).getAttribute('aria-current')).toBeNull();
    }
  });
  it('names each bottom tab by the text it shows, so a voice user can say what they see (WCAG 2.5.3)', () => {
    shell();
    const bottom = screen.getAllByRole('navigation', { name: 'Main' })[1]!;
    for (const link of within(bottom).getAllByRole('link')) expect(link.hasAttribute('aria-label')).toBe(false);
    expect(within(bottom).getByRole('link', { name: 'News' }).getAttribute('href')).toBe('/news');
  });
  it('renders the actions slot in the top bar', () => {
    shell();
    expect(within(screen.getByRole('banner')).getByRole('link', { name: 'Sign in' })).toBeTruthy();
  });
  it('widens the content column only when asked', () => {
    const { unmount } = shell();
    expect(screen.getByRole('main').className).toContain('max-w-6xl');
    unmount();
    shell('/', { width: 'wide' });
    expect(screen.getByRole('main').className).toContain('max-w-[88rem]');
  });
  it('scrolls to the top when the screen changes', () => {
    const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    shell('/news');
    expect(scroll).toHaveBeenCalledWith({ top: 0, behavior: 'instant' });
    scroll.mockRestore();
  });
  // Both navs are named Main; CSS shows exactly one at any width, which happy-dom cannot see. The browser test (shell.spec.ts) runs this rule for real.
  it('has no structural accessibility violations', async () => {
    const { container } = shell('/pyqs');
    const result = await axe.run(container, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false }, 'landmark-unique': { enabled: false } } });
    expect(result.violations.map((v) => v.id)).toEqual([]);
  });
});
