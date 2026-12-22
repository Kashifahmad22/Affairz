import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import * as React from 'react';
import { useState } from 'react';
import { AdminShell } from './AdminShell';

const sections = [{ key: 'overview', label: 'Overview' }, { key: 'news', label: 'News CMS' }, { key: 'review', label: 'Review queue' }];

function Harness({ onSelect = () => undefined, notice }: { onSelect?: (key: string) => void; notice?: React.ReactNode }) {
  const [active, setActive] = useState('overview');
  return <AdminShell sections={sections} active={active} onSelect={(k) => { setActive(k); onSelect(k); }} title="Editorial control room" notice={notice}><p>Panel for {active}</p></AdminShell>;
}

/** A page like the real one: skip link, top bar, <main> holding the shell, bottom tabs, and one element that was already hidden. */
function Frame({ children }: { children: React.ReactNode }) {
  return <div>
    <a data-testid="skip" href="#content">Skip to content</a>
    <header data-testid="topbar"><a href="/">Home</a></header>
    <main id="content"><p>Other page content</p>{children}</main>
    <nav data-testid="bottom" aria-label="Main"><a href="/news">News</a></nav>
    <div data-testid="pre-hidden" {...{ inert: "" }} aria-hidden="true">Already hidden</div>
  </div>;
}

describe('AdminShell', () => {
  it('is a labelled vertical tablist with one selected tab and a tabpanel it controls', () => {
    render(<Harness />);
    const list = screen.getByRole('tablist', { name: 'Admin sections' });
    expect(list.getAttribute('aria-orientation')).toBe('vertical');
    const tabs = within(list).getAllByRole('tab');
    expect(tabs.map((t) => t.textContent)).toEqual(['Overview', 'News CMS', 'Review queue']);
    expect(tabs.map((t) => t.getAttribute('aria-selected'))).toEqual(['true', 'false', 'false']);
    const panel = screen.getByRole('tabpanel');
    expect(panel.id).toBe('admin-panel-overview');
    expect(panel.getAttribute('aria-labelledby')).toBe('admin-tab-overview');
    expect(tabs[0]!.getAttribute('aria-controls')).toBe(panel.id);
    expect(panel.textContent).toBe('Panel for overview');
  });
  it('keeps the existing tab ids so desks and tests that look them up still work', () => {
    render(<Harness />);
    expect(document.getElementById('admin-tab-news')).toBeTruthy();
    expect(document.getElementById('admin-tab-review')).toBeTruthy();
  });
  it('has one h1, a breadcrumb that names the active section, and an optional status line', async () => {
    render(<Harness notice={<p role="status">Saved.</p>} />);
    expect(screen.getAllByRole('heading', { level: 1 }).map((h) => h.textContent)).toEqual(['Editorial control room']);
    const crumbs = screen.getByRole('navigation', { name: 'Breadcrumb' });
    expect(within(crumbs).getByText('Overview').getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('status').textContent).toBe('Saved.');
    await userEvent.click(screen.getByRole('tab', { name: 'News CMS' }));
    expect(within(crumbs).getByText('News CMS').getAttribute('aria-current')).toBe('page');
  });
  it('selects with a click and reports the key', async () => {
    const onSelect = vi.fn();
    render(<Harness onSelect={onSelect} />);
    await userEvent.click(screen.getByRole('tab', { name: 'Review queue' }));
    expect(onSelect).toHaveBeenCalledWith('review');
    expect(screen.getByRole('tabpanel').textContent).toBe('Panel for review');
  });
  it('puts only the selected tab in the Tab order and moves with Up, Down, Home and End, wrapping at the ends', async () => {
    render(<Harness />);
    const [overview, news, review] = screen.getAllByRole('tab') as HTMLButtonElement[];
    expect([overview!.tabIndex, news!.tabIndex, review!.tabIndex]).toEqual([0, -1, -1]);
    overview!.focus();
    await userEvent.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(news);
    expect(news!.getAttribute('aria-selected')).toBe('true');
    await userEvent.keyboard('{End}');
    expect(document.activeElement).toBe(review);
    await userEvent.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(overview);
    await userEvent.keyboard('{ArrowUp}');
    expect(document.activeElement).toBe(review);
    await userEvent.keyboard('{Home}');
    expect(document.activeElement).toBe(overview);
  });
  it('opens the drawer from the Sections button, moves focus in, and closes with Esc back to the button', async () => {
    render(<Harness />);
    const button = screen.getByRole('button', { name: 'Sections' });
    expect(button.getAttribute('aria-expanded')).toBe('false');
    await userEvent.click(button);
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(document.activeElement).toBe(screen.getByRole('tab', { name: 'Overview' }));
    expect(document.body.style.overflow).toBe('hidden');
    await userEvent.keyboard('{Escape}');
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(button);
    expect(document.body.style.overflow).toBe('');
  });
  it('makes everything outside the drawer inert and hidden from assistive technology, and restores it exactly on close', async () => {
    render(<Frame><Harness /></Frame>);
    const outside = ['skip', 'topbar', 'bottom'].map((id) => screen.getByTestId(id));
    const heading = screen.getByRole('heading', { level: 1 });
    const alreadyHidden = screen.getByTestId('pre-hidden');
    const isDead = (el: Element) => Boolean(el.closest('[inert]')) && Boolean(el.closest('[aria-hidden="true"]'));
    await userEvent.click(screen.getByRole('button', { name: 'Sections' }));
    for (const el of outside) expect(isDead(el), el.getAttribute('data-testid')!).toBe(true);
    expect(isDead(heading.closest('header')!), 'the page header inside the shell').toBe(true);
    expect(isDead(screen.getByRole('tabpanel', { hidden: true })), 'the section content').toBe(true);
    const drawer = screen.getByRole('tablist').parentElement!;
    expect(drawer.hasAttribute('inert')).toBe(false);
    expect(drawer.closest('[inert]')).toBeNull();
    expect(screen.getByRole('button', { name: 'Close sections' }).closest('[inert],[aria-hidden="true"]')).toBeNull();
    // Assistive technology sees only the drawer: the page's links and headings are gone from the accessibility tree.
    expect(screen.queryByRole('link', { name: 'Skip to content' })).toBeNull();
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull();
    await userEvent.keyboard('{Escape}');
    for (const el of outside) { expect(el.hasAttribute('inert')).toBe(false); expect(el.hasAttribute('aria-hidden')).toBe(false); }
    expect(screen.getByRole('heading', { level: 1 })).toBeTruthy();
    expect(alreadyHidden.hasAttribute('inert')).toBe(true);
    expect(alreadyHidden.getAttribute('aria-hidden')).toBe('true'); // it was hidden before the drawer opened, and still is
  });
  it('keeps the scrim live so it can dismiss the drawer, and a click on it closes the drawer and returns focus', async () => {
    const { container } = render(<Frame><Harness /></Frame>);
    const button = screen.getByRole('button', { name: 'Sections' });
    await userEvent.click(button);
    const scrim = container.querySelector<HTMLButtonElement>('button[aria-hidden="true"][tabindex="-1"]')!;
    expect(scrim.closest('[inert]')).toBeNull();
    await userEvent.click(scrim);
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(button);
  });
  it('does not leave anything inert when it unmounts with the drawer open', async () => {
    const { unmount } = render(<Frame><Harness /></Frame>);
    await userEvent.click(screen.getByRole('button', { name: 'Sections' }));
    unmount();
    expect(document.querySelector('[inert]:not([data-testid="pre-hidden"])')).toBeNull();
  });
  it('closes the drawer on choosing a section or on the close button, and returns focus to the opener', async () => {
    render(<Harness />);
    const button = screen.getByRole('button', { name: 'Sections' });
    await userEvent.click(button);
    await userEvent.click(screen.getByRole('tab', { name: 'News CMS' }));
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(button);
    expect(screen.getByRole('tabpanel').textContent).toBe('Panel for news');
    await userEvent.click(button);
    await userEvent.click(screen.getByRole('button', { name: 'Close sections' }));
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(button);
  });
  it('traps Tab inside the open drawer', async () => {
    render(<Harness />);
    await userEvent.click(screen.getByRole('button', { name: 'Sections' }));
    const close = screen.getByRole('button', { name: 'Close sections' });
    const overview = screen.getByRole('tab', { name: 'Overview' });
    expect(document.activeElement).toBe(overview);
    await userEvent.tab(); // only the selected tab is tabbable, so Tab wraps to the close button
    expect(document.activeElement).toBe(close);
    await userEvent.tab({ shift: true });
    expect(document.activeElement).toBe(overview);
  });
  it('has no structural accessibility violations, drawer closed or open', async () => {
    const { container } = render(<Harness />);
    const run = async () => (await axe.run(container, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } })).violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`);
    expect(await run()).toEqual([]);
    await userEvent.click(screen.getByRole('button', { name: 'Sections' }));
    expect(await run()).toEqual([]);
  });
});

describe('AdminShell keys when the selection lags behind', () => {
  it('moves from the focused tab, not from the selected one, so quick key presses never repeat or skip a section', async () => {
    // The selection can arrive a moment after the key press (a URL change); here it never arrives at all.
    render(<AdminShell sections={sections} active="overview" onSelect={() => undefined} title="Editorial control room"><p>Panel</p></AdminShell>);
    screen.getByRole('tab', { name: 'Overview' }).focus();
    await userEvent.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(screen.getByRole('tab', { name: 'News CMS' }));
    await userEvent.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(screen.getByRole('tab', { name: 'Review queue' }));
    await userEvent.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(screen.getByRole('tab', { name: 'Overview' }));
    await userEvent.keyboard('{End}');
    await userEvent.keyboard('{ArrowUp}');
    expect(document.activeElement).toBe(screen.getByRole('tab', { name: 'News CMS' }));
  });
});
