import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { useState } from 'react';
import { AdminShell } from './AdminShell';

const sections = [{ key: 'overview', label: 'Overview' }, { key: 'news', label: 'News CMS' }, { key: 'review', label: 'Review queue' }];

function Harness({ onSelect = () => undefined, notice }: { onSelect?: (key: string) => void; notice?: React.ReactNode }) {
  const [active, setActive] = useState('overview');
  return <AdminShell sections={sections} active={active} onSelect={(k) => { setActive(k); onSelect(k); }} title="Editorial control room" notice={notice}><p>Panel for {active}</p></AdminShell>;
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
  it('makes the section content inert (the heading stays readable) while the drawer is open and restores it after', async () => {
    const { container } = render(<Harness />);
    const content = screen.getByRole('tabpanel').parentElement!;
    await userEvent.click(screen.getByRole('button', { name: 'Sections' }));
    expect(content.hasAttribute('inert')).toBe(true);
    await userEvent.keyboard('{Escape}');
    expect(content.hasAttribute('inert')).toBe(false);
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
