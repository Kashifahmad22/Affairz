import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { Tabs } from './Tabs';

const tabs = [{ id: 'read', label: 'Read', panel: <p>Reading panel</p> }, { id: 'facts', label: 'Facts', panel: <p>Facts panel</p> }, { id: 'pyq', label: 'PYQs', panel: <p>PYQ panel</p> }];

describe('Tabs', () => {
  it('has the tab semantics: a named list, tabs, one selected, panels labelled by their tab', () => {
    render(<Tabs tabs={tabs} label="Article sections" />);
    expect(screen.getByRole('tablist', { name: 'Article sections' })).toBeTruthy();
    const all = screen.getAllByRole('tab');
    expect(all.map((t) => t.getAttribute('aria-selected'))).toEqual(['true', 'false', 'false']);
    const panel = screen.getByRole('tabpanel', { name: 'Read' });
    expect(panel.textContent).toBe('Reading panel');
    expect(all[0]!.getAttribute('aria-controls')).toBe(panel.id);
  });
  it('shows only the selected panel', async () => {
    render(<Tabs tabs={tabs} label="Sections" />);
    const factsPanel = () => screen.getByText('Facts panel').closest('[role="tabpanel"]') as HTMLElement;
    expect(factsPanel().hidden).toBe(true); // present for aria-controls, but not shown
    expect((screen.getByText('Reading panel').closest('[role="tabpanel"]') as HTMLElement).hidden).toBe(false);
    await userEvent.click(screen.getByRole('tab', { name: 'Facts' }));
    expect(factsPanel().hidden).toBe(false);
    expect((screen.getByText('Reading panel').closest('[role="tabpanel"]') as HTMLElement).hidden).toBe(true);
  });
  it('only the selected tab is in the Tab order, and arrows, Home and End move and select', async () => {
    render(<Tabs tabs={tabs} label="Sections" />);
    const [read, facts, pyq] = screen.getAllByRole('tab') as HTMLButtonElement[];
    expect([read, facts, pyq].map((t) => t!.tabIndex)).toEqual([0, -1, -1]);
    read!.focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(facts);
    expect(facts!.getAttribute('aria-selected')).toBe('true');
    await userEvent.keyboard('{End}');
    expect(document.activeElement).toBe(pyq);
    await userEvent.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(read); // wraps
    await userEvent.keyboard('{ArrowLeft}');
    expect(document.activeElement).toBe(pyq); // wraps back
    await userEvent.keyboard('{Home}');
    expect(document.activeElement).toBe(read);
  });
  it('Tab moves from the selected tab into its panel', async () => {
    render(<Tabs tabs={tabs} label="Sections" />);
    screen.getAllByRole('tab')[0]!.focus();
    await userEvent.tab();
    expect(document.activeElement).toBe(screen.getByRole('tabpanel'));
  });
  it('can be controlled and reports changes', async () => {
    const onValueChange = vi.fn();
    function Controlled() { const [v, setV] = useState('pyq'); return <Tabs tabs={tabs} label="Sections" value={v} onValueChange={(id) => { onValueChange(id); setV(id); }} />; }
    render(<Controlled />);
    expect(screen.getByRole('tab', { name: 'PYQs' }).getAttribute('aria-selected')).toBe('true');
    await userEvent.click(screen.getByRole('tab', { name: 'Read' }));
    expect(onValueChange).toHaveBeenCalledWith('read');
    expect(screen.getByRole('tabpanel', { name: 'Read' })).toBeTruthy();
  });
});
