import { beforeEach, describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { applyChoice, setChoice, startTheme, THEME_KEY, useThemeChoice } from './theme';

const html = () => document.documentElement;

describe('theme behaviour in a browser-like DOM', () => {
  beforeEach(() => {
    localStorage.clear();
    html().removeAttribute('data-theme');
    document.head.innerHTML = '<meta name="theme-color" content="#000"><meta name="color-scheme" content="light">';
  });

  it('starts light when nothing is stored, even if the device prefers dark', () => {
    window.matchMedia = ((q: string) => ({ matches: q.includes('dark'), media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
    startTheme();
    expect(html().getAttribute('data-theme')).toBe('light');
    expect(document.querySelector('meta[name="theme-color"]')?.getAttribute('content')).toBe('#2338c8');
  });

  it('starts dark only when the student chose it earlier', () => {
    localStorage.setItem(THEME_KEY, 'dark');
    startTheme();
    expect(html().getAttribute('data-theme')).toBe('dark');
    expect(document.querySelector('meta[name="color-scheme"]')?.getAttribute('content')).toBe('dark');
  });

  it('ignores the retired "system" value left from earlier builds', () => {
    localStorage.setItem(THEME_KEY, 'system');
    startTheme();
    expect(html().getAttribute('data-theme')).toBe('light');
  });

  it('saves dark, forgets the key for light, and tells components', () => {
    const { result } = renderHook(() => useThemeChoice());
    expect(result.current[0]).toBe('light');
    act(() => result.current[1]('dark'));
    expect(result.current[0]).toBe('dark');
    expect(localStorage.getItem(THEME_KEY)).toBe('dark');
    expect(html().getAttribute('data-theme')).toBe('dark');
    act(() => result.current[1]('light'));
    expect(result.current[0]).toBe('light');
    expect(localStorage.getItem(THEME_KEY)).toBeNull();
  });

  it('applyChoice and setChoice agree', () => {
    applyChoice('dark');
    expect(html().getAttribute('data-theme')).toBe('dark');
    setChoice('light');
    expect(html().getAttribute('data-theme')).toBe('light');
  });
});
