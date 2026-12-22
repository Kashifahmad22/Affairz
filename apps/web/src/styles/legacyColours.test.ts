import { readdirSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Phase A6 guard. The old colour names (slate, red, amber, green, emerald) were replaced by the semantic tokens
 * (muted, faint, ink, chip, line, edge, ok, bad, warn and their soft partners) and deleted from tailwind.config.js and
 * tokens.css. A class with one of those names would now produce no style at all, silently, so none may appear in src.
 */
const LEGACY = /\b(?:[a-z0-9-]+:)*(?:text|bg|border|ring|divide|from|to|via|fill|stroke|outline|decoration|placeholder|accent|shadow|caret)-(?:slate|red|amber|green|emerald)-\d{2,3}\b|--c-(?:slate|red|amber|green|emerald)-\d+/g;

const root = fileURLToPath(new URL('..', import.meta.url));
function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.(ts|tsx|css)$/.test(name) && !/\.test\./.test(name) ? [path] : [];
  });
}
const found: Record<string, string[]> = {};
for (const path of sources(root)) {
  const rel = relative(root, path).split('\\').join('/');
  const hits = readFileSync(path, 'utf8').match(LEGACY);
  if (hits) found[rel] = hits;
}

describe('legacy colour names (A6)', () => {
  it('do not appear anywhere in src (they no longer exist, so a use would render unstyled)', () => {
    expect(Object.entries(found).map(([file, hits]) => `${file}: ${[...new Set(hits)].join(', ')}`)).toEqual([]);
  });
  it('are not defined in the tokens or the Tailwind config', () => {
    const tokens = readFileSync(join(root, 'styles/tokens.css'), 'utf8');
    const config = readFileSync(fileURLToPath(new URL('../../tailwind.config.js', import.meta.url)), 'utf8');
    expect(tokens.match(LEGACY) ?? []).toEqual([]);
    expect(config).not.toMatch(/\b(slate|red|amber|green|emerald):\s*\{/);
  });
});
