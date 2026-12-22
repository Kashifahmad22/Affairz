import { useSyncExternalStore } from 'react';

/** Light is the default for everyone. Dark is an explicit choice made on the Profile page; the device setting is ignored. */
export type ThemeChoice = 'light' | 'dark';
export const THEME_KEY = 'affairz_theme';
const listeners = new Set<() => void>();

/** Anything that is not exactly "dark" (missing, corrupt, the retired "system" value) means light. */
export function parseChoice(value: unknown): ThemeChoice {
  return value === 'dark' ? 'dark' : 'light';
}

export function readChoice(): ThemeChoice {
  try { return parseChoice(localStorage.getItem(THEME_KEY)); } catch { return 'light'; }
}

/** Browser chrome colours (mobile address bar). Match the page ground so the top of the screen does not flash. */
export const THEME_COLOURS: Record<ThemeChoice, string> = { light: '#2338c8', dark: '#0b0e1c' };

/** Writes the choice to <html> so CSS and the browser chrome follow it. */
export function applyChoice(choice: ThemeChoice) {
  const root = document.documentElement;
  root.setAttribute('data-theme', choice);
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', THEME_COLOURS[choice]));
  document.querySelectorAll('meta[name="color-scheme"]').forEach((m) => m.setAttribute('content', choice));
}

export function setChoice(choice: ThemeChoice) {
  try { if (choice === 'light') localStorage.removeItem(THEME_KEY); else localStorage.setItem(THEME_KEY, choice); } catch { /* private mode: still applies for this visit */ }
  applyChoice(choice);
  listeners.forEach((l) => l());
}

/** Call once at start-up: applies the saved choice, light when there is none. */
export function startTheme() {
  applyChoice(readChoice());
}

/** [current choice, setter]. Re-renders when the choice changes anywhere in the app. */
export function useThemeChoice(): [ThemeChoice, (choice: ThemeChoice) => void] {
  const choice = useSyncExternalStore((cb) => { listeners.add(cb); return () => { listeners.delete(cb); }; }, readChoice, () => 'light' as ThemeChoice);
  return [choice, setChoice];
}
