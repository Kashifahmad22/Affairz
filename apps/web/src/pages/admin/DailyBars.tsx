import { shortDay } from './overviewModel';

export type DailyPoint = { date: string; values: number[] };

/**
 * Daily counts as plain bars (stacked when there are several series). The picture is a labelled image and the same numbers are in a table
 * under "Show as table", so nothing depends on seeing the bars or telling their colours apart.
 */
export function DailyBars({ title, names, points }: { title: string; names: string[]; points: DailyPoint[] }) {
  const totals = points.map((p) => p.values.reduce((a, b) => a + b, 0));
  const max = Math.max(1, ...totals);
  const sum = totals.reduce((a, b) => a + b, 0);
  const busiest = points[totals.indexOf(Math.max(...totals))];
  const label = sum === 0 ? `${title}: none in this period.` : `${title}: ${sum} in total. Busiest day ${shortDay(busiest!.date)} with ${Math.max(...totals)}.`;
  const shades = ['fill-pen', 'fill-muted'];
  return <div className="space-y-2">
    <svg viewBox={`0 0 ${points.length * 10} 64`} role="img" aria-label={label} preserveAspectRatio="none" className="h-24 w-full rounded-control bg-surface">
      {points.map((p, i) => { let y = 64; return p.values.map((v, s) => { const h = (v / max) * 60; y -= h; return h > 0 ? <rect key={`${i}-${s}`} x={i * 10 + 1} y={y} width={8} height={h} className={shades[s] ?? 'fill-muted'} /> : null; }); })}
    </svg>
    <p className="flex flex-wrap gap-x-4 text-sm text-muted">
      <span>{shortDay(points[0]!.date)} to {shortDay(points[points.length - 1]!.date)}</span>
      {names.map((n, s) => <span key={n} className="inline-flex items-center gap-1.5"><svg aria-hidden="true" viewBox="0 0 10 10" className={`h-2.5 w-2.5 ${shades[s] ?? 'fill-muted'}`}><rect width="10" height="10" /></svg>{n}</span>)}
    </p>
    {sum === 0 && <p className="text-sm text-muted">Nothing was recorded in this period.</p>}
    <details>
      <summary className="cursor-pointer text-sm text-pen">Show as table</summary>
      <div role="region" aria-label={`${title}, table`} tabIndex={0} className="mt-2 max-h-72 overflow-auto rounded-control border border-edge">
        <table className="w-full text-left text-sm"><caption className="sr-only">{title}</caption>
          <thead className="sticky top-0 bg-raised"><tr><th scope="col" className="p-2">Day</th>{names.map((n) => <th scope="col" key={n} className="p-2 text-right">{n}</th>)}</tr></thead>
          <tbody>{points.map((p) => <tr key={p.date} className="border-t border-edge"><th scope="row" className="p-2 font-normal">{shortDay(p.date)}</th>{p.values.map((v, s) => <td key={s} className="p-2 text-right">{v}</td>)}</tr>)}</tbody>
        </table>
      </div>
    </details>
  </div>;
}
