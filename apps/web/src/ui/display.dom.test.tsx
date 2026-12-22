import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Alert } from './Alert';
import { Badge } from './Badge';
import { Card } from './Card';
import { EmptyState } from './EmptyState';
import { Button } from './Button';

describe('Alert', () => {
  it('interrupts for danger and is polite for everything else', () => {
    const { rerender } = render(<Alert tone="danger" title="Could not save">Try again.</Alert>);
    expect(screen.getByRole('alert').textContent).toContain('Could not save');
    for (const tone of ['info', 'success', 'warning'] as const) { rerender(<Alert tone={tone} title="Note" />); expect(screen.getByRole('status')).toBeTruthy(); expect(screen.queryByRole('alert')).toBeNull(); }
  });
  it('has a dismiss button only when it can be dismissed', async () => {
    const onDismiss = vi.fn();
    const { rerender } = render(<Alert title="Hi" />);
    expect(screen.queryByRole('button')).toBeNull();
    rerender(<Alert title="Hi" onDismiss={onDismiss} />);
    await userEvent.click(screen.getByRole('button', { name: 'Dismiss message' }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
  it('never relies on colour alone: every tone has an icon that is hidden from screen readers', () => {
    const { container } = render(<Alert tone="warning" title="Careful" />);
    const svg = container.querySelector('svg')!;
    expect(svg.getAttribute('aria-hidden')).toBe('true');
  });
});

describe('Badge', () => {
  it('renders its words and is not interactive', () => {
    render(<Badge tone="success">Published</Badge>);
    expect(screen.getByText('Published')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('Card', () => {
  it('renders as the element asked for, so it can be a labelled region', () => {
    render(<Card as="section" aria-label="Progress"><h2>Progress</h2></Card>);
    expect(screen.getByRole('region', { name: 'Progress' })).toBeTruthy();
  });
});

describe('EmptyState', () => {
  it('explains, offers a next step and uses the requested heading level', () => {
    render(<EmptyState title="Nothing saved yet" description="Save an article to find it here." action={<Button>Browse articles</Button>} headingLevel={2} />);
    expect(screen.getByRole('heading', { level: 2, name: 'Nothing saved yet' })).toBeTruthy();
    expect(screen.getByText('Save an article to find it here.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Browse articles' })).toBeTruthy();
  });
});
