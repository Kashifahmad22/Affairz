import { whyRows } from '../../lib/articleView';
import type { Detail } from './types';

/** Why this article is worth studying, taken only from its saved tags. Not shown when there are none. */
export function WhyItMatters({ item, connectedCount }: { item: Detail; connectedCount: number }) {
  const rows = whyRows(item, connectedCount);
  if (!rows.length) return null;
  return <section aria-labelledby="why-heading" className="card p-5 md:p-6"><h2 id="why-heading" className="text-2xl">Why it matters</h2><dl className="mt-4 grid gap-x-6 gap-y-3 sm:grid-cols-[auto_1fr]">{rows.map((row) => <div key={row.label} className="contents"><dt className="text-sm font-medium text-muted">{row.label}</dt><dd className="flex flex-wrap gap-2 text-sm">{row.values.map((value) => <span key={value} className="rounded-full bg-chip px-2 py-1">{value}</span>)}</dd></div>)}</dl></section>;
}
