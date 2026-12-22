import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { Button } from './Button';
import { Dialog } from './Dialog';
import { Input } from './controls';

function Harness({ role, onClose }: { role?: 'dialog' | 'alertdialog'; onClose?: () => void }) {
  const [open, setOpen] = useState(false);
  return <div>
    <button type="button" onClick={() => setOpen(true)}>Open dialog</button>
    <p>Page behind</p>
    <Dialog open={open} onClose={() => { onClose?.(); setOpen(false); }} title="Discard changes?" description="Your edits will be lost." role={role}
      footer={<><Button variant="secondary" onClick={() => setOpen(false)}>Keep editing</Button><Button variant="danger" onClick={() => setOpen(false)}>Discard</Button></>}>
      <Input aria-label="Reason" />
    </Dialog>
  </div>;
}
const open = async () => { await userEvent.click(screen.getByRole('button', { name: 'Open dialog' })); };

describe('Dialog', () => {
  it('renders nothing while closed', () => {
    render(<Harness />);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  it('is a named, described, modal dialog when open', async () => {
    render(<Harness />);
    await open();
    const dialog = screen.getByRole('dialog', { name: 'Discard changes?' });
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(dialog.getAttribute('aria-describedby')).toBe(screen.getByText('Your edits will be lost.').id);
  });
  it('moves focus inside on open, to the first control', async () => {
    render(<Harness />);
    await open();
    expect(screen.getByRole('dialog').contains(document.activeElement)).toBe(true);
  });
  it('traps Tab and Shift+Tab inside the dialog', async () => {
    render(<Harness />);
    await open();
    const dialog = screen.getByRole('dialog');
    for (let i = 0; i < 8; i++) { await userEvent.tab(); expect(dialog.contains(document.activeElement)).toBe(true); }
    for (let i = 0; i < 8; i++) { await userEvent.tab({ shift: true }); expect(dialog.contains(document.activeElement)).toBe(true); }
  });
  it('closes on Escape and returns focus to the opener', async () => {
    const onClose = vi.fn();
    render(<Harness onClose={onClose} />);
    const opener = screen.getByRole('button', { name: 'Open dialog' });
    await open();
    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(opener);
  });
  it('closes from the close button and by clicking the scrim', async () => {
    render(<Harness />);
    await open();
    await userEvent.click(screen.getByRole('button', { name: 'Close dialog' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    await open();
    await userEvent.click(document.querySelector('[data-dialog-root] > [aria-hidden="true"]')!);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  it('an alert dialog (a question that needs an answer) is not dismissed by the scrim', async () => {
    render(<Harness role="alertdialog" />);
    await open();
    await userEvent.click(document.querySelector('[data-dialog-root] > [aria-hidden="true"]')!);
    expect(screen.getByRole('alertdialog')).toBeTruthy();
  });
  it('makes the page behind inert and locks scroll, then restores both exactly', async () => {
    document.body.style.overflow = 'auto';
    const { container } = render(<Harness />);
    await open();
    expect(container.hasAttribute('inert')).toBe(true);
    expect(container.getAttribute('aria-hidden')).toBe('true');
    expect(document.body.style.overflow).toBe('hidden');
    await userEvent.keyboard('{Escape}');
    expect(container.hasAttribute('inert')).toBe(false);
    expect(container.getAttribute('aria-hidden')).toBeNull();
    expect(document.body.style.overflow).toBe('auto');
  });
  it('keeps an element that was already inert inert after closing', async () => {
    const other = document.createElement('div');
    other.setAttribute('inert', ''); other.id = 'already-inert';
    document.body.appendChild(other);
    render(<Harness />);
    await open();
    await userEvent.keyboard('{Escape}');
    expect(other.hasAttribute('inert')).toBe(true);
  });
});
