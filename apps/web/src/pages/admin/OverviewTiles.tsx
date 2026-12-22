import type { ReactNode } from 'react';
import type { StatusCounts } from './overviewModel';

/** One Overview figure: a heading, its numbers, and the exact definition behind them. */
export function Tile({ id, title, how, children }: { id: string; title: string; how: string; children: ReactNode }) {
  return <section aria-labelledby={`ov-${id}`} className="card flex flex-col gap-2 p-4">
    <h3 id={`ov-${id}`} className="text-base font-semibold text-muted">{title}</h3>
    <div className="space-y-1">{children}</div>
    <details className="mt-auto pt-2 text-sm">
      <summary className="cursor-pointer text-pen">How this is counted</summary>
      <p className="mt-1 text-muted">{how}</p>
    </details>
  </section>;
}

export const Big = ({ value, unit }: { value: number; unit: string }) => <p><span className="text-3xl font-bold text-pen">{value}</span> <span className="text-muted">{unit}</span></p>;

/** A short list of "label  number" lines. */
export function Lines({ rows }: { rows: [string, ReactNode][] }) {
  return <dl className="space-y-0.5 text-sm">{rows.map(([label, value]) => <div key={label} className="flex flex-wrap justify-between gap-x-3"><dt className="text-muted">{label}</dt><dd className="font-semibold">{value}</dd></div>)}</dl>;
}

export const statusRows = (c: StatusCounts): [string, ReactNode][] => [['Published', c.published], ['In review', c.inReview], ['Draft', c.draft], ['Archived', c.archived], ['All', c.total]];
export const titleCase = (status: string) => status.charAt(0) + status.slice(1).toLowerCase();
