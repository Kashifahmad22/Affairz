import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const state = { signedIn: false };
vi.mock('../lib/session', () => ({ useSignedIn: () => state.signedIn, useMe: () => ({ data: state.signedIn ? { name: 'asha rao', role: 'STUDENT' } : undefined }) }));
vi.mock('../lib/progress', () => ({ useProgress: () => ({ data: state.signedIn ? { streak: { current: 4, studiedToday: true } } : undefined }) }));
const { Layout } = await import('./Layout');

const view = (path = '/') => render(<MemoryRouter initialEntries={[path]}><Layout language="en" onLanguageChange={() => undefined}><h1>Page</h1></Layout></MemoryRouter>);

describe('Layout (student shell with its data)', () => {
  beforeEach(() => { state.signedIn = false; });
  it('offers Sign in to a visitor and no streak or profile', () => {
    view();
    const bar = within(screen.getByRole('banner'));
    expect(bar.getByRole('link', { name: 'Sign in' }).getAttribute('href')).toBe('/login');
    expect(bar.queryByRole('link', { name: /Streak/ })).toBeNull();
  });
  it('shows the streak and the profile initial to a signed-in student', () => {
    state.signedIn = true;
    view();
    const bar = within(screen.getByRole('banner'));
    expect(bar.getByRole('link', { name: 'Streak: 4 days' }).getAttribute('href')).toBe('/profile');
    const profile = bar.getByRole('link', { name: 'Profile: asha rao' });
    expect(profile.textContent).toBe('A');
    expect(profile.getAttribute('href')).toBe('/profile');
    expect(bar.queryByRole('link', { name: 'Sign in' })).toBeNull();
  });
  it('uses the wider column on admin routes only', () => {
    const { unmount } = view('/admin');
    expect(screen.getByRole('main').className).toContain('max-w-[88rem]');
    unmount();
    view('/news');
    expect(screen.getByRole('main').className).toContain('max-w-6xl');
  });
});
