import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const read = (rel: string) => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8');
const fontsCss = read('./fonts.css');
const urls = [...fontsCss.matchAll(/url\('([^']+)'\)/g)].map((m) => m[1]!);

describe('self-hosted fonts', () => {
  it('declares font files and every one of them exists', () => {
    expect(urls.length).toBeGreaterThanOrEqual(12);
    for (const u of urls) expect(existsSync(fileURLToPath(new URL(u, import.meta.url))), u).toBe(true);
  });
  it('ships a licence text for each family', () => {
    expect(existsSync(fileURLToPath(new URL('../assets/fonts/LICENSE-Hind-OFL.txt', import.meta.url)))).toBe(true);
    expect(existsSync(fileURLToPath(new URL('../assets/fonts/LICENSE-Bricolage-Grotesque-OFL.txt', import.meta.url)))).toBe(true);
  });
  it('makes no request to a third-party font host from the page or the stylesheets', () => {
    const files = [read('../../index.html'), read('../index.css'), fontsCss, read('./tokens.css')];
    for (const text of files) expect(text).not.toMatch(/fonts\.googleapis|fonts\.gstatic|use\.typekit|cdnjs|unpkg|jsdelivr/i);
  });
  it('lets Latin-Extended win over Devanagari for the rupee sign, so English pages never fetch the Devanagari file', () => {
    const order = [...fontsCss.matchAll(/font-family: 'Hind'[^}]*src: url\('\.\.\/assets\/fonts\/hind-(devanagari|latin-ext|latin)-/g)].map((m) => m[1]);
    expect(order.indexOf('devanagari')).toBeLessThan(order.indexOf('latin-ext'));
    expect(order.lastIndexOf('devanagari')).toBeLessThan(order.indexOf('latin-ext'));
  });
});
