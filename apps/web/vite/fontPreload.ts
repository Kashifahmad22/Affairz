import type { Plugin } from 'vite';

/** Fonts the first paint of every page uses: body text and display headings, Latin subset only. The rest load on demand. */
export const PRELOAD_PATTERNS = [/source-sans-3-latin-wght-normal/, /bricolage-grotesque-latin-opsz-normal/];

/** Builds the <link> tags for the matching emitted files. Pure, so it can be tested without a build. */
export function preloadTags(fileNames: string[], base = '/'): { tag: string; attrs: Record<string, string | boolean>; injectTo: 'head' }[] {
  const out: { tag: string; attrs: Record<string, string | boolean>; injectTo: 'head' }[] = [];
  for (const pattern of PRELOAD_PATTERNS) {
    const file = fileNames.find((name) => name.endsWith('.woff2') && pattern.test(name));
    if (file) out.push({ tag: 'link', attrs: { rel: 'preload', as: 'font', type: 'font/woff2', crossorigin: '', href: `${base}${file}` }, injectTo: 'head' });
  }
  return out;
}

/** Adds <link rel="preload" as="font"> for the two first-paint fonts to the built index.html, using the hashed file names. Build only. */
export function fontPreload(): Plugin {
  let base = '/';
  return {
    name: 'affairz-font-preload',
    apply: 'build',
    configResolved(config) { base = config.base.endsWith('/') ? config.base : `${config.base}/`; },
    transformIndexHtml: {
      order: 'post',
      handler(_html, ctx) {
        return preloadTags(Object.keys(ctx.bundle ?? {}), base);
      },
    },
  };
}
