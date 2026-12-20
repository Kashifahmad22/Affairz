import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ThemeSetting } from './ThemeSetting';
import { startTheme, THEME_KEY } from '../lib/theme';

describe('ThemeSetting (Profile)', () => {
  beforeEach(() => { localStorage.clear(); startTheme(); });

  it('shows dark as off by default and the page is light', () => {
    render(<ThemeSetting />);
    expect(screen.getByRole('switch', { name: 'Dark theme' }).getAttribute('aria-checked')).toBe('false');
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
  });
  it('turns dark on and off, remembering the choice only while it is dark', async () => {
    render(<ThemeSetting />);
    await userEvent.click(screen.getByRole('switch', { name: 'Dark theme' }));
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(localStorage.getItem(THEME_KEY)).toBe('dark');
    await userEvent.click(screen.getByRole('switch', { name: 'Dark theme' }));
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    expect(localStorage.getItem(THEME_KEY)).toBeNull();
  });
  it('reflects a saved dark choice when it appears', () => {
    localStorage.setItem(THEME_KEY, 'dark'); startTheme();
    render(<ThemeSetting />);
    expect(screen.getByRole('switch').getAttribute('aria-checked')).toBe('true');
  });
});
