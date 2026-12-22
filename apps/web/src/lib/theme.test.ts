import { describe, expect, it } from 'vitest';
import { parseChoice, THEME_COLOURS } from './theme';

describe('theme', () => {
  it('is light unless the stored choice is exactly "dark"', () => {
    expect(parseChoice('dark')).toBe('dark');
    expect(parseChoice('light')).toBe('light');
    expect(parseChoice(null)).toBe('light');
    expect(parseChoice(undefined)).toBe('light');
    expect(parseChoice('purple')).toBe('light');
    expect(parseChoice('system')).toBe('light'); // the retired device-following value
  });
  it('has a browser-chrome colour for each theme', () => {
    expect(THEME_COLOURS.light).toMatch(/^#[0-9a-f]{6}$/);
    expect(THEME_COLOURS.dark).toMatch(/^#[0-9a-f]{6}$/);
  });
});
