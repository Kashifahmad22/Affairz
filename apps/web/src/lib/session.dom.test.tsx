import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import { fake } from '../test/fakeApi';
import { renderPage } from '../test/renderPage';

vi.mock('./api', async (importActual) => { const actual = await importActual<typeof import('./api')>(); return { ...actual, ...(await import('../test/fakeApi')).makeFakeApi(actual.ApiError) }; });
const { useMe, useSignedIn } = await import('./session');
const { ApiError } = await import('./api');

function Probe() {
  const signedIn = useSignedIn();
  const me = useMe();
  return <p>{signedIn ? 'signed in' : 'signed out'} · {me.data ? me.data.name : 'no account'}</p>;
}

describe('useMe', () => {
  beforeEach(() => { fake.reset(); localStorage.clear(); localStorage.setItem('affairz_token', 'saved-token'); });

  it('keeps the token and shows the account while the server accepts it', async () => {
    fake.routes = { '/auth/me': { id: 'a', email: 'a@example.test', name: 'Asha', role: 'STUDENT' } };
    renderPage(<Probe />);
    expect(await screen.findByText('signed in · Asha')).toBeTruthy();
    expect(localStorage.getItem('affairz_token')).toBe('saved-token');
  });

  it('signs out (removes the saved token) when the server answers 401, for an expired, deleted or disabled account', async () => {
    fake.routes = { '/auth/me': () => { throw new ApiError('Invalid or expired token', undefined, 401); } };
    renderPage(<Probe />);
    await waitFor(() => expect(screen.getByText('signed out · no account')).toBeTruthy());
    expect(localStorage.getItem('affairz_token')).toBeNull();
  });

  it('keeps the token on any other error, such as the server being down', async () => {
    fake.routes = { '/auth/me': () => { throw new ApiError('Server error', undefined, 500); } };
    renderPage(<Probe />);
    await waitFor(() => expect(fake.calls.length).toBeGreaterThan(0));
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(localStorage.getItem('affairz_token')).toBe('saved-token');
    expect(screen.getByText('signed in · no account')).toBeTruthy();
  });
});
