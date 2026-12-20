import { describe, expect, it } from 'vitest';
import { preloadTags } from './fontPreload';

const files = [
  'assets/index-abc.js', 'assets/index-abc.css',
  'assets/source-sans-3-latin-wght-normal-HASH1.woff2', 'assets/source-sans-3-latin-ext-wght-normal-HASH2.woff2',
  'assets/bricolage-grotesque-latin-opsz-normal-HASH3.woff2', 'assets/bricolage-grotesque-latin-ext-opsz-normal-HASH4.woff2',
  'assets/hind-devanagari-400-normal-HASH5.woff2',
];

describe('font preload', () => {
  it('preloads only the two Latin first-paint fonts, with crossorigin as fonts require', () => {
    const tags = preloadTags(files);
    expect(tags.map((t) => t.attrs.href)).toEqual(['/assets/source-sans-3-latin-wght-normal-HASH1.woff2', '/assets/bricolage-grotesque-latin-opsz-normal-HASH3.woff2']);
    for (const t of tags) expect(t.attrs).toMatchObject({ rel: 'preload', as: 'font', type: 'font/woff2', crossorigin: '' });
  });
  it('never preloads Latin-Extended or Devanagari, which most pages do not use', () => {
    const hrefs = preloadTags(files).map((t) => String(t.attrs.href));
    expect(hrefs.some((h) => /latin-ext|devanagari/.test(h))).toBe(false);
  });
  it('respects a base path and skips files that are missing', () => {
    expect(preloadTags(files, '/app/')[0]!.attrs.href).toMatch(/^\/app\/assets\//);
    expect(preloadTags(['assets/index.js'])).toEqual([]);
  });
});
