import { safeHref } from '../../lib/safeHref';
import type { Detail } from './types';

/** Full text (only when the source allows it), the link to the original, and the source line. */
export function FullText({ text }: { text: string }) {
  return <section><h2 className="text-2xl">Full text</h2><div className="mt-4 max-w-[68ch] whitespace-pre-wrap leading-8 text-ink">{text}</div></section>;
}

export function SourceLinks({ item }: { item: Detail }) {
  return <>{safeHref(item.originalUrl ?? item.sourceUrl) && <a href={safeHref(item.originalUrl ?? item.sourceUrl)} target="_blank" rel="noopener noreferrer" className="inline-block rounded-full border border-pen px-4 py-2 text-sm text-pen">Read the original at {item.source?.name ?? item.sourceName}</a>}<p className="text-sm text-faint">Source: {safeHref(item.sourceUrl) ? <a className="text-pen underline" href={safeHref(item.sourceUrl)} target="_blank" rel="noopener noreferrer">{item.sourceName}</a> : item.sourceName}</p></>;
}
