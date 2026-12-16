import { createHash } from 'node:crypto';

/** Normalise question/article text and hash it so re-imports can be detected. */
export function contentHash(text: string): string {
  const normalised = text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/^\s*(?:q(?:uestion)?\.?\s*)?\d+\s*[.):-]\s*/u, '')
    .replace(/[\p{P}\p{S}]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return createHash('sha256').update(normalised, 'utf8').digest('hex');
}
