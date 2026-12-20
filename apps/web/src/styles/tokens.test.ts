import { describe, expect, it } from 'vitest';
import { contrast, themeTokens } from './contrast';

/**
 * Every colour pair that carries meaning, with the WCAG 2.2 minimum it must reach.
 * 4.5 = normal text (SC 1.4.3). 3 = large text, icons, control borders and focus rings (SC 1.4.11).
 */
const PAIRS: { fg: string; bg: string; min: number; what: string }[] = [
  // Text on every ground
  ...['c-paper', 'c-surface', 'c-raised', 'c-chip'].flatMap((bg) => [
    { fg: 'c-ink', bg, min: 4.5, what: `primary text on ${bg}` },
    { fg: 'c-muted', bg, min: 4.5, what: `secondary text on ${bg}` },
    { fg: 'c-faint', bg, min: 4.5, what: `hint text on ${bg}` },
  ]),
  // Accent
  { fg: 'c-pen', bg: 'c-surface', min: 4.5, what: 'link text on surface' },
  { fg: 'c-pen', bg: 'c-paper', min: 4.5, what: 'link text on paper' },
  { fg: 'c-pen', bg: 'c-pen-soft', min: 4.5, what: 'accent text on its soft fill' },
  { fg: 'c-on-accent', bg: 'c-pen', min: 4.5, what: 'primary button label' },
  { fg: 'c-on-accent', bg: 'c-pen-hover', min: 4.5, what: 'primary button label on hover' },
  { fg: 'c-on-hero', bg: 'c-hero', min: 4.5, what: 'text on the dark feature panel' },
  { fg: 'c-on-ink', bg: 'c-ink', min: 4.5, what: 'text on a filled ink background' },
  { fg: 'c-on-mark', bg: 'c-mark', min: 4.5, what: 'text on the highlighter' },
  { fg: 'c-ink', bg: 'c-mark-soft', min: 4.5, what: 'text on the soft highlighter' },
  // Status text on plain and tinted grounds
  ...(['ok', 'bad', 'warn'] as const).flatMap((s) => [
    { fg: `c-${s}`, bg: 'c-surface', min: 4.5, what: `${s} text on surface` },
    { fg: `c-${s}`, bg: 'c-paper', min: 4.5, what: `${s} text on paper` },
    { fg: `c-${s}`, bg: `c-${s}-soft`, min: 4.5, what: `${s} text on its soft fill` },
  ]),
  // Non-text contrast (SC 1.4.11): control boundaries and the focus ring
  { fg: 'c-edge', bg: 'c-surface', min: 3, what: 'control border on surface' },
  { fg: 'c-edge', bg: 'c-paper', min: 3, what: 'control border on paper' },
  { fg: 'c-pen', bg: 'c-surface', min: 3, what: 'focus ring on surface' },
  { fg: 'c-pen', bg: 'c-paper', min: 3, what: 'focus ring on paper' },
  { fg: 'c-pen', bg: 'c-raised', min: 3, what: 'focus ring on raised' },
  // Legacy names still used by existing pages (removed in A6)
  { fg: 'c-slate-600', bg: 'c-surface', min: 4.5, what: 'legacy slate-600 on surface' },
  { fg: 'c-slate-500', bg: 'c-paper', min: 4.5, what: 'legacy slate-500 on paper' },
  { fg: 'c-red-700', bg: 'c-red-50', min: 4.5, what: 'legacy error text on its fill' },
  { fg: 'c-amber-800', bg: 'c-amber-50', min: 4.5, what: 'legacy warning text on its fill' },
  { fg: 'c-green-800', bg: 'c-green-50', min: 4.5, what: 'legacy success text on its fill' },
];

describe.each(['light', 'dark'] as const)('colour tokens, %s theme', (theme) => {
  const tokens = themeTokens(theme);
  it.each(PAIRS)('$what reaches $min:1', ({ fg, bg, min }) => {
    expect(tokens[fg], `${fg} is defined`).toBeDefined();
    expect(tokens[bg], `${bg} is defined`).toBeDefined();
    const ratio = contrast(tokens[fg]!, tokens[bg]!);
    expect(ratio, `${fg} on ${bg} = ${ratio.toFixed(2)}`).toBeGreaterThanOrEqual(min);
  });
});

describe('token structure', () => {
  const light = Object.keys(themeTokens('light')).filter((k) => k.startsWith('c-')).sort();
  const dark = Object.keys(themeTokens('dark')).filter((k) => k.startsWith('c-')).sort();
  it('defines every semantic colour in both themes', () => { expect(dark).toEqual(light); });
  it('keeps the colour names existing pages and Tailwind rely on', () => {
    for (const name of ['c-ink', 'c-paper', 'c-pen', 'c-mark', 'c-line', 'c-ok', 'c-bad', 'c-surface', 'c-raised', 'c-edge', 'c-hero', 'c-on-accent', 'c-on-ink', 'c-slate-500', 'c-red-700', 'c-heat-4']) expect(light).toContain(name);
  });
  it('changes the theme-specific values (guards against dark being a copy of light)', () => {
    expect(themeTokens('dark')['c-paper']).not.toEqual(themeTokens('light')['c-paper']);
  });
  it('contrast helper matches known WCAG values', () => {
    expect(contrast([0, 0, 0], [255, 255, 255])).toBeCloseTo(21, 0);
    expect(contrast([119, 119, 119], [255, 255, 255])).toBeCloseTo(4.48, 1);
  });
});
