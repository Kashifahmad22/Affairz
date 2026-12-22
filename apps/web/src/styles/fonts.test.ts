import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const read = (rel: string) => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8');
const fontsCss = read('./fonts.css');
const urls = [...fontsCss.matchAll(/url\('([^']+)'\)/g)].map((m) => m[1]!);

describe('self-hosted fonts', () => {
  it('declares font files and every one of them exists', () => {
    expect(urls.length).toBeGreaterThanOrEqual(6);
    for (const u of urls) expect(existsSync(fileURLToPath(new URL(u, import.meta.url))), u).toBe(true);
  });
  it('ships a licence text for each family', () => {
    expect(existsSync(fileURLToPath(new URL('../assets/fonts/LICENSE-Hind-OFL.txt', import.meta.url)))).toBe(true);
    expect(existsSync(fileURLToPath(new URL('../assets/fonts/LICENSE-Bricolage-Grotesque-OFL.txt', import.meta.url)))).toBe(true);
    expect(existsSync(fileURLToPath(new URL('../assets/fonts/LICENSE-Source-Sans-3-OFL.txt', import.meta.url)))).toBe(true);
  });
  it('makes no request to a third-party font host from the page or the stylesheets', () => {
    const files = [read('../../index.html'), read('../index.css'), fontsCss, read('./tokens.css')];
    for (const text of files) expect(text).not.toMatch(/fonts\.googleapis|fonts\.gstatic|use\.typekit|cdnjs|unpkg|jsdelivr/i);
  });
  it('uses Hind for Devanagari only, never for Latin, so English text cannot fall to it', () => {
    const hind = [...fontsCss.matchAll(/font-family: 'Hind'[^}]*src: url\('[^']*hind-([a-z-]+)-/g)].map((m) => m[1]);
    expect(hind.length).toBeGreaterThan(0);
    expect(new Set(hind)).toEqual(new Set(['devanagari']));
  });
  it('declares Source Sans 3 as a variable font covering weights 400 to 700 and Latin plus Latin-Extended', () => {
    const faces = [...fontsCss.matchAll(/font-family: 'Source Sans 3';[^}]*\}/g)].map((m) => m[0]);
    expect(faces).toHaveLength(2);
    for (const f of faces) expect(f).toMatch(/font-weight: 200 900/);
  });
  it('defines a metric-matched fallback for each real family, with size and line-box overrides', () => {
    for (const fam of ['Source Sans 3 Fallback', 'Bricolage Grotesque Fallback']) {
      const faces = [...fontsCss.matchAll(new RegExp(`font-family: '${fam}';[^}]*\\}`, 'g'))].map((m) => m[0]);
      expect(faces.length, fam).toBe(fam.startsWith('Source') ? 3 : 2);
      for (const f of faces) expect(f).toMatch(/size-adjust: [\d.]+%.*ascent-override: [\d.]+%.*descent-override: [\d.]+%.*line-gap-override: 0%/);
    }
  });
  it('puts the fallbacks right after their real family in the Tailwind stacks, and Hind after Source Sans 3', () => {
    const cfg = read('../../tailwind.config.js');
    expect(cfg).toMatch(/sans: \['"Source Sans 3"', '"Source Sans 3 Fallback"', 'Hind'/);
    expect(cfg).toMatch(/display: \['"Bricolage Grotesque"', '"Bricolage Grotesque Fallback"'/);
  });
});
