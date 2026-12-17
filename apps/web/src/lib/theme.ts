import { useSyncExternalStore } from 'react';

/** What the student chose. 'system' (the default) follows the device's light/dark setting. */
export type ThemeChoice = 'system' | 'light' | 'dark';
export const THEME_KEY = 'affairz_theme';
const CYCLE: ThemeChoice[] = ['system', 'light', 'dark'];
const listeners = new Set<() => void>();

export function parseChoice(value: unknown): ThemeChoice {
  return value === 'light' || value === 'dark' ? value : 'system';
}

export function nextChoice(current: ThemeChoice): ThemeChoice {
  return CYCLE[(CYCLE.indexOf(current) + 1) % CYCLE.length];
}

export function readChoice(): ThemeChoice {
  try { return parseChoice(localStorage.getItem(THEME_KEY)); } catch { return 'system'; }
}

/** The theme actually shown, given the choice and the device setting. */
export function resolveTheme(choice: ThemeChoice, systemDark: boolean): 'light' | 'dark' {
  return choice === 'system' ? (systemDark ? 'dark' : 'light') : choice;
}

const systemDark = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-color-scheme: dark)').matches;

/** Writes the choice to <html> so CSS and the browser chrome follow it. 'system' removes the override. */
export function applyChoice(choice: ThemeChoice) {
  const root = document.documentElement;
  if (choice === 'system') root.removeAttribute('data-theme'); else root.setAttribute('data-theme', choice);
  const colour = resolveTheme(choice, systemDark()) === 'dark' ? '#0b0e1c' : '#2338c8';
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', colour));
}

export function setChoice(choice: ThemeChoice) {
  try { if (choice === 'system') localStorage.removeItem(THEME_KEY); else localStorage.setItem(THEME_KEY, choice); } catch { /* private mode: still applies for this visit */ }
  applyChoice(choice);
  listeners.forEach((l) => l());
}

/** Call once at start-up: applies the saved choice and keeps 'system' in step with the device. */
export function startTheme() {
  try { localStorage.removeItem(THEME_KEY); } catch { /* ignore */ } // no switch in the UI: always follow the device
  applyChoice('system');
  if (typeof window.matchMedia === 'function') window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { applyChoice('system'); });
}

export function useThemeChoice(): [ThemeChoice, () => void] {
  const choice = useSyncExternalStore((cb) => { listeners.add(cb); return () => { listeners.delete(cb); }; }, readChoice, () => 'system' as ThemeChoice);
  return [choice, () => setChoice(nextChoice(choice))];
}
