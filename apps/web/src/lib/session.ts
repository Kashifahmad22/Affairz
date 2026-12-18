import * as React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { getJson } from './api';
import { isSignedIn } from './progress';

const listeners = new Set<() => void>();
const announce = () => listeners.forEach((fn) => fn());
/** Re-renders anything that depends on whether a student is signed in. */
export function useSignedIn(): boolean {
  return React.useSyncExternalStore((fn) => { listeners.add(fn); window.addEventListener('storage', fn); return () => { listeners.delete(fn); window.removeEventListener('storage', fn); }; }, isSignedIn);
}

export type Me = { id: string; email: string; name: string; role: 'STUDENT' | 'ADMIN'; preferredLanguage?: 'EN' | 'HI' };

export function useMe() {
  return useQuery({ queryKey: ['session-me'], queryFn: () => getJson<Me>('/auth/me'), enabled: useSignedIn(), retry: false, staleTime: 300000 });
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
