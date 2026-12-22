import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Button, buttonClasses } from './Button';

describe('Button', () => {
  it('is type="button" by default so it never submits a form by accident', () => {
    render(<form onSubmit={(e) => e.preventDefault()}><Button>Save</Button></form>);
    expect(screen.getByRole('button', { name: 'Save' }).getAttribute('type')).toBe('button');
  });
  it('submits a form only when asked to', async () => {
    const onSubmit = vi.fn((e: { preventDefault: () => void }) => e.preventDefault());
    render(<form onSubmit={onSubmit}><Button type="submit">Send</Button></form>);
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });
  it('calls onClick, and is activated by keyboard', async () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Go</Button>);
    await userEvent.tab();
    await userEvent.keyboard('{Enter}');
    await userEvent.keyboard(' ');
    expect(onClick).toHaveBeenCalledTimes(2);
  });
  it('does nothing and says so when disabled', async () => {
    const onClick = vi.fn();
    render(<Button disabled onClick={onClick}>Go</Button>);
    await userEvent.click(screen.getByRole('button'));
    expect(onClick).not.toHaveBeenCalled();
    expect((screen.getByRole('button') as HTMLButtonElement).disabled).toBe(true);
  });
  it('while loading is disabled, busy, keeps its label and ignores clicks', async () => {
    const onClick = vi.fn();
    render(<Button loading onClick={onClick}>Saving</Button>);
    const button = screen.getByRole('button', { name: 'Saving' }) as HTMLButtonElement;
    await userEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
    expect(button.disabled).toBe(true);
    expect(button.getAttribute('aria-busy')).toBe('true');
  });
  it('has a 44px minimum height at the default size, and only the dense size is smaller', () => {
    expect(buttonClasses({ size: 'md' })).toContain('min-h-11');
    expect(buttonClasses({ size: 'lg' })).toContain('min-h-12');
    expect(buttonClasses({ size: 'sm' })).toContain('min-h-9');
  });
  it('produces a different look for each variant, and a full-width option', () => {
    const looks = new Set((['primary', 'secondary', 'quiet', 'danger'] as const).map((variant) => buttonClasses({ variant })));
    expect(looks.size).toBe(4);
    expect(buttonClasses({ fullWidth: true })).toContain('w-full');
  });
  it('forwards a ref and extra attributes', () => {
    let ref: HTMLButtonElement | null = null;
    render(<Button ref={(el) => { ref = el; }} data-x="1" aria-label="Close">×</Button>);
    expect(ref).toBe(screen.getByRole('button', { name: 'Close' }));
    expect(screen.getByRole('button').getAttribute('data-x')).toBe('1');
  });
});
