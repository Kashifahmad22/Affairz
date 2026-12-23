import * as React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { ApiError, getJson } from './api';
import { isSignedIn } from './progress';

const listeners = new Set<() => void>();
const announce = () => listeners.forEach((fn) => fn());
/** Re-renders anything that depends on whether a student is signed in. */
export function useSignedIn(): boolean {
  return React.useSyncExternalStore((fn) => { listeners.add(fn); window.addEventListener('storage', fn); return () => { listeners.delete(fn); window.removeEventListener('storage', fn); }; }, isSignedIn);
}

import type { Role } from './roles';
export type Me = { id: string; email: string; name: string; role: Role };

/**
 * The signed-in account. If the server says the token is no longer good (expired, account deleted or disabled) the saved token is removed, so the
 * page shows the signed-out state instead of failing quietly. Any other error leaves the token alone.
 */
export function useMe() {
  const client = useQueryClient();
  return useQuery({
    queryKey: ['session-me'], enabled: useSignedIn(), retry: false, staleTime: 300000,
    queryFn: async () => {
      try { return await getJson<Me>('/auth/me'); } catch (error) {
        if (error instanceof ApiError && error.status === 401) { localStorage.removeItem('affairz_token'); client.removeQueries(); announce(); }
        throw error;
      }
    },
  });
}

/** Only follow a "next" address that stays inside the app. */
export const safeNext = (value: string | null): string => (value && /^\/(?!\/)/.test(value) ? value : '/');

export function useSession() {
  const client = useQueryClient();
  const navigate = useNavigate();
  return {
    start(token: string) { localStorage.setItem('affairz_token', token); client.clear(); announce(); },
    end() { localStorage.removeItem('affairz_token'); client.clear(); announce(); navigate('/'); },
  };
}
