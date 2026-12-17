import { describe, expect, it } from 'vitest';
import { nextChoice, parseChoice, resolveTheme } from './theme';

describe('theme', () => {
  it('only accepts known choices and falls back to the device setting', () => {
    expect(parseChoice('dark')).toBe('dark');
    expect(parseChoice('light')).toBe('light');
    expect(parseChoice('purple')).toBe('system');
    expect(parseChoice(null)).toBe('system');
  });
  it('follows the device unless a choice was made', () => {
    expect(resolveTheme('system', true)).toBe('dark');
    expect(resolveTheme('system', false)).toBe('light');
    expect(resolveTheme('light', true)).toBe('light');
    expect(resolveTheme('dark', false)).toBe('dark');
  });
  it('cycles system, light, dark', () => {
    expect(nextChoice('system')).toBe('light');
    expect(nextChoice('light')).toBe('dark');
    expect(nextChoice('dark')).toBe('system');
  });
});
