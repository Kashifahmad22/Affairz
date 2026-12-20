import { formatLabels, labelFor } from '../../lib/patternLabels';
import type { GroupRow, ResultSummary } from '../../lib/resultSummary';

function Table({ title, rows, label }: { title: string; rows: GroupRow[]; label: (name: string) => string }) {
  if (!rows.length) return null;
  return <div><h3 className="text-lg">{title}</h3><div className="mt-2"><table className="w-full text-left text-sm"><caption className="sr-only">{title}, weakest first</caption>
    <thead className="text-muted"><tr><th scope="col" className="py-2 pr-3 font-medium">{title.replace('Accuracy by ', '').replace(/^./, (c) => c.toUpperCase())}</th><th scope="col" className="px-1 py-2 text-right font-medium sm:px-2">Right</th><th scope="col" className="px-1 py-2 text-right font-medium sm:px-2">Wrong</th><th scope="col" className="px-1 py-2 text-right font-medium sm:px-2">Skipped</th><th scope="col" className="py-2 pl-2 text-right font-medium">Accuracy</th></tr></thead>
    <tbody className="divide-y divide-line">{rows.map((row) => <tr key={row.name}><th scope="row" className="py-2 pr-3 font-medium">{label(row.name)}</th><td className="px-1 py-2 text-right sm:px-2">{row.right}</td><td className="px-1 py-2 text-right sm:px-2">{row.wrong}</td><td className="px-1 py-2 text-right sm:px-2">{row.skipped}</td><td className="py-2 pl-2 text-right font-semibold">{row.right + row.wrong ? `${row.accuracy}%` : '–'}</td></tr>)}</tbody></table></div></div>;
}

/** Where the answers went in a finished set: accuracy by subject and by question style (weakest first), and marks lost when the marking has negatives. */
const twoPlaces = (value: number) => Math.round(value * 100) / 100;

export function ResultBreakdown({ summary, marks = false }: { summary: ResultSummary; marks?: boolean }) {
  const lost = twoPlaces(summary.marksLost);
  if (!summary.bySubject.length && !summary.byFormat.length && !(marks && summary.marksLost)) return null;
  return <section aria-labelledby="breakdown-heading" className="card space-y-5 p-5"><h2 id="breakdown-heading">Where the answers went</h2>
    {marks && lost > 0 && <p className="rounded-xl bg-bad-soft p-3 text-bad"><strong>{lost}</strong> {lost === 1 ? 'mark was' : 'marks were'} lost to {summary.wrong} wrong {summary.wrong === 1 ? 'answer' : 'answers'}. A skipped question loses nothing.</p>}
    <Table title="Accuracy by subject" rows={summary.bySubject} label={(name) => name} />
    <Table title="Accuracy by question style" rows={summary.byFormat} label={(name) => labelFor(formatLabels, name)} />
  </section>;
}
