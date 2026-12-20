/** WCAG 2.2 contrast helpers and a reader for src/styles/tokens.css, used by tests so the CSS file stays the one source of truth. */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export type Rgb = [number, number, number];
export type TokenMap = Record<string, string>;

const channel = (v: number) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
export const luminance = ([r, g, b]: Rgb) => 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
export function contrast(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const css = () => readFileSync(fileURLToPath(new URL('./tokens.css', import.meta.url)), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

/** Every `--name: value;` declaration inside blocks whose selector matches. */
function declarations(source: string, selectorPattern: RegExp): TokenMap {
  const out: TokenMap = {};
  for (const block of source.matchAll(/([^{}]+)\{([^{}]*(?:\([^)]*\)[^{}]*)*)\}/g)) {
    if (!selectorPattern.test(block[1]!.trim())) continue;
    for (const d of block[2]!.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) out[d[1]!] = d[2]!.trim();
  }
  return out;
}

/** Resolved colour triplets for a theme: the shared primitives plus the theme's own declarations, var() followed to the end. */
export function themeTokens(theme: 'light' | 'dark'): Record<string, Rgb> {
  const source = css();
  const raw = { ...declarations(source, /^:root$/), ...(theme === 'dark' ? declarations(source, /^:root\[data-theme='dark'\]$/) : {}) };
  const resolve = (value: string, depth = 0): string => {
    if (depth > 8) throw new Error(`token alias loop at ${value}`);
    const m = /^var\((--[\w-]+)\)$/.exec(value);
    return m ? resolve(raw[m[1]!] ?? (() => { throw new Error(`unknown token ${m[1]}`); })(), depth + 1) : value;
  };
  const out: Record<string, Rgb> = {};
  for (const [name, value] of Object.entries(raw)) {
    const v = resolve(value);
    const nums = /^(\d{1,3}) (\d{1,3}) (\d{1,3})$/.exec(v);
    if (nums) out[name.replace(/^--/, '')] = [Number(nums[1]), Number(nums[2]), Number(nums[3])];
  }
  return out;
}
