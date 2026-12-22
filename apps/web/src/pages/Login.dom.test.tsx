import axe from 'axe-core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import userEvent from '@testing-library/user-event';
import { screen, waitFor } from '@testing-library/react';
import { useLocation } from 'react-router-dom';
import { fake } from '../test/fakeApi';
import { renderPage } from '../test/renderPage';

vi.mock('../lib/api', async (importActual) => { const actual = await importActual<typeof import('../lib/api')>(); return { ...actual, ...(await import('../test/fakeApi')).makeFakeApi(actual.ApiError) }; });
const { Login } = await import('./Login');

const Url = () => { const l = useLocation(); return <output data-testid="url">{l.pathname + l.search}</output>; };
const open = (path = '/login', props: { initialMode?: 'signin' | 'signup' } = {}) => renderPage(<><Login {...props} /><Url /></>, path);
const url = () => screen.getByTestId('url').textContent;
const password = () => document.querySelector('input[autocomplete$="password"]') as HTMLInputElement;
const submitButton = () => document.querySelector('button.btn-primary') as HTMLElement;
const formSwitch = () => document.querySelector('form p button') as HTMLElement;
const tab = (name: string) => screen.getByRole('tab', { name });
const reply = (role = 'STUDENT') => ({ token: 'tok', user: { role, name: 'Asha' } });
const requestBody = (path: string) => JSON.parse(String(fake.calls.find((c) => c.path === path)?.init?.body));

describe('Login page (behaviour pinned before the tab keyboard work)', () => {
  beforeEach(() => { fake.reset(); localStorage.clear(); });

  it('opens on Sign in at /login and on Create account at /signup or with initialMode', () => {
    open('/login');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Welcome back');
    expect(tab('Sign in').getAttribute('aria-selected')).toBe('true'); expect(tab('Create account').getAttribute('aria-selected')).toBe('false');
    expect(screen.queryByLabelText('Your name')).toBeNull();
  });
  it('opens on Create account for /signup', () => {
    open('/signup');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Create your account');
    expect(tab('Create account').getAttribute('aria-selected')).toBe('true'); expect(screen.getByLabelText('Your name')).toBeTruthy();
  });
  it('honours initialMode over the path', () => {
    open('/login', { initialMode: 'signup' });
    expect(tab('Create account').getAttribute('aria-selected')).toBe('true');
  });
  it('has a tablist named Account with the two tabs', () => {
    open();
    expect(screen.getByRole('tablist', { name: 'Account' })).toBeTruthy();
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['Sign in', 'Create account']);
  });
  it('switches mode by clicking a tab or the link in the form, never changing the address', async () => {
    const user = userEvent.setup(); open();
    await user.click(tab('Create account'));
    expect(screen.getByLabelText('Your name')).toBeTruthy(); expect(url()).toBe('/login');
    await user.click(formSwitch());
    expect(tab('Sign in').getAttribute('aria-selected')).toBe('true'); expect(screen.queryByLabelText('Your name')).toBeNull();
    await user.click(formSwitch());
    expect(tab('Create account').getAttribute('aria-selected')).toBe('true'); expect(url()).toBe('/login');
  });
  it('keeps what was typed and clears an error when the mode changes', async () => {
    const user = userEvent.setup(); open('/login');
    await user.type(screen.getByLabelText('Email'), 'a@b.co'); await user.type(password(), 'password-123');
    await user.click(submitButton());
    expect((await screen.findByRole('alert')).textContent).toContain('No fake route');
    await user.click(tab('Create account'));
    expect(screen.queryByRole('alert')).toBeNull();
    expect((screen.getByLabelText('Email') as HTMLInputElement).value).toBe('a@b.co'); expect(password().value).toBe('password-123');
  });
  it('does not send a new account whose password is under 8 characters', async () => {
    const user = userEvent.setup(); open('/signup');
    await user.type(screen.getByLabelText('Your name'), 'Asha'); await user.type(screen.getByLabelText('Email'), 'a@b.co'); await user.type(password(), 'short');
    await user.click(submitButton());
    expect(fake.calls).toHaveLength(0);
  });
  it('signs in with email and password, stores the token and goes to the safe next address', async () => {
    fake.routes = { '/auth/login': reply() };
    const user = userEvent.setup(); open('/login?next=/study%3Ftab%3Dquiz');
    await user.type(screen.getByLabelText('Email'), 'a@b.co'); await user.type(password(), 'password-123');
    await user.click(submitButton());
    await waitFor(() => expect(url()).toBe('/study?tab=quiz'));
    expect(requestBody('/auth/login')).toEqual({ email: 'a@b.co', password: 'password-123' }); expect(localStorage.getItem('affairz_token')).toBe('tok');
  });
  it('ignores a next address that leaves the app, and sends an admin to /admin', async () => {
    fake.routes = { '/auth/login': reply('ADMIN') };
    const user = userEvent.setup(); open('/login?next=//evil.example');
    await user.type(screen.getByLabelText('Email'), 'a@b.co'); await user.type(password(), 'password-123');
    await user.click(submitButton());
    await waitFor(() => expect(url()).toBe('/admin'));
  });
  it('creates an account with name, email and password', async () => {
    fake.routes = { '/auth/register': reply() };
    const user = userEvent.setup(); open('/signup');
    await user.type(screen.getByLabelText('Your name'), 'Asha'); await user.type(screen.getByLabelText('Email'), 'a@b.co'); await user.type(password(), 'password-123');
    await user.click(submitButton());
    await waitFor(() => expect(localStorage.getItem('affairz_token')).toBe('tok'));
    expect(requestBody('/auth/register')).toEqual({ name: 'Asha', email: 'a@b.co', password: 'password-123' }); expect(url()).toBe('/');
  });
  it('shows the failure message from the server and does not store a token', async () => {
    fake.routes = {};
    const user = userEvent.setup(); open('/login');
    await user.type(screen.getByLabelText('Email'), 'a@b.co'); await user.type(password(), 'password-123');
    await user.click(submitButton());
    expect((await screen.findByRole('alert')).textContent).toContain('No fake route');
    expect(localStorage.getItem('affairz_token')).toBeNull(); expect(url()).toBe('/login');
  });
});

describe('Login tabs: keyboard and ARIA', () => {
  beforeEach(() => { fake.reset(); localStorage.clear(); });

  it('makes only the selected tab a Tab stop and gives both tabs ids', () => {
    open('/login');
    expect(screen.getAllByRole('tab').map((t) => [t.textContent, t.getAttribute('tabindex')])).toEqual([['Sign in', '0'], ['Create account', '-1']]);
    for (const t of screen.getAllByRole('tab')) expect(t.id).toBeTruthy();
  });
  it('makes Create account the Tab stop when the page opens on it', () => {
    open('/signup');
    expect(screen.getAllByRole('tab').map((t) => [t.textContent, t.getAttribute('tabindex')])).toEqual([['Sign in', '-1'], ['Create account', '0']]);
  });
  it('has one tabpanel around the form, labelled by the selected tab, which both tabs control', async () => {
    const user = userEvent.setup(); open('/login');
    const panels = screen.getAllByRole('tabpanel'); expect(panels).toHaveLength(1);
    expect(panels[0].getAttribute('aria-labelledby')).toBe(tab('Sign in').id);
    expect(panels[0].contains(screen.getByLabelText('Email'))).toBe(true); expect(panels[0].contains(screen.getByRole('heading', { level: 1 }))).toBe(false);
    for (const name of ['Sign in', 'Create account']) expect(tab(name).getAttribute('aria-controls')).toBe(panels[0].id);
    await user.click(tab('Create account'));
    expect(screen.getByRole('tabpanel').id).toBe(panels[0].id); expect(screen.getByRole('tabpanel').getAttribute('aria-labelledby')).toBe(tab('Create account').id);
    expect(tab('Create account').getAttribute('tabindex')).toBe('0'); expect(tab('Sign in').getAttribute('tabindex')).toBe('-1');
  });
  it('moves focus with Left, Right, Home and End, wrapping, without selecting or changing the address', async () => {
    const user = userEvent.setup(); open('/login');
    tab('Sign in').focus();
    await user.keyboard('{ArrowRight}'); expect(document.activeElement).toBe(tab('Create account'));
    await user.keyboard('{ArrowRight}'); expect(document.activeElement).toBe(tab('Sign in'));
    await user.keyboard('{ArrowLeft}'); expect(document.activeElement).toBe(tab('Create account'));
    await user.keyboard('{Home}'); expect(document.activeElement).toBe(tab('Sign in'));
    await user.keyboard('{End}'); expect(document.activeElement).toBe(tab('Create account'));
    expect(tab('Sign in').getAttribute('aria-selected')).toBe('true'); expect(screen.queryByLabelText('Your name')).toBeNull(); expect(url()).toBe('/login');
  });
  it('selects the focused tab only on Enter or Space', async () => {
    const user = userEvent.setup(); open('/login');
    tab('Sign in').focus(); await user.keyboard('{ArrowRight}');
    expect(tab('Create account').getAttribute('aria-selected')).toBe('false');
    await user.keyboard('{Enter}');
    expect(tab('Create account').getAttribute('aria-selected')).toBe('true'); expect(screen.getByLabelText('Your name')).toBeTruthy();
    await user.keyboard('{ArrowLeft}{ }');
    expect(tab('Sign in').getAttribute('aria-selected')).toBe('true'); expect(screen.queryByLabelText('Your name')).toBeNull();
  });
  it('keeps typed values when a tab is chosen from the keyboard', async () => {
    const user = userEvent.setup(); open('/login');
    await user.type(screen.getByLabelText('Email'), 'a@b.co'); tab('Sign in').focus();
    await user.keyboard('{ArrowRight}{Enter}');
    expect((screen.getByLabelText('Email') as HTMLInputElement).value).toBe('a@b.co');
  });
  it('has no axe violations in either mode', async () => {
    const user = userEvent.setup(); const { container } = open('/login');
    for (let i = 0; i < 2; i += 1) {
      const result = await axe.run(container, { rules: { 'color-contrast': { enabled: false } } });
      expect(result.violations.map((v) => v.id)).toEqual([]);
      if (i === 0) await user.click(tab('Create account'));
    }
  });
});
