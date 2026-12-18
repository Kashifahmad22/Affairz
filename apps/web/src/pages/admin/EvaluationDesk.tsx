import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiRequest } from '../../lib/api';
import { MISS_CAP, YEAR_COLUMNS, formatMetric, isUntestable, missView, safeText, truncationNotice, yearCell, yearDetails, yearRows } from '../../lib/evalFormat';

type Run = { id: string; kind: 'LINKING' | 'BACKTEST'; method: string; params: unknown; gitSha?: string | null; datasetSummary: unknown; metrics: Record<string, unknown>; createdAt: string };
type RunDetail = Run & { misses: { id: string; detail: unknown }[] };

export function EvaluationDesk() {
  const [kind, setKind] = React.useState<'' | 'LINKING' | 'BACKTEST'>('');
  const [selectedId, setSelectedId] = React.useState('');
  const runs = useQuery({ queryKey: ['eval-runs', kind], queryFn: () => apiRequest<Run[]>(`/admin/eval/runs${kind ? `?kind=${kind}` : ''}`) });
  const detail = useQuery({ queryKey: ['eval-run', selectedId], queryFn: () => apiRequest<RunDetail>(`/admin/eval/runs/${selectedId}`), enabled: Boolean(selectedId) });
  const list = runs.data?.data ?? [];
  return <div className="space-y-5">
    <div className="flex items-center gap-3"><h2 className="text-2xl">Evaluation runs</h2><select aria-label="Run kind" value={kind} onChange={(event) => { setKind(event.target.value as typeof kind); setSelectedId(''); }} className="field !w-auto"><option value="">All kinds</option><option value="LINKING">Linking</option><option value="BACKTEST">Backtest</option></select></div>
    {runs.isError && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">Could not load runs.</p>}
    {runs.isSuccess && list.length === 0 && <p className="card p-5">No evaluation runs yet</p>}
    <div className="grid gap-6 lg:grid-cols-[1fr_2fr]">
      <div className="space-y-2">{list.map((run) => <button type="button" key={run.id} onClick={() => setSelectedId(run.id)} aria-pressed={selectedId === run.id} className={`block min-h-[44px] w-full rounded-xl border bg-surface p-3 text-left ${selectedId === run.id ? 'border-pen' : 'border-line'}`}><p className="text-sm text-pen">{run.kind} · {new Date(run.createdAt).toLocaleString()}</p><p>{run.method}</p></button>)}</div>
      {detail.data && <RunView run={detail.data.data} />}
    </div>
  </div>;
}

function RunView({ run }: { run: RunDetail }) {
  const scalars = Object.entries(run.metrics ?? {}).filter(([key, value]) => key !== 'years' && (typeof value !== 'object' || value === null));
  const years = yearRows(run.metrics);
  const misses = run.misses ?? [];
  const view = missView(misses, MISS_CAP);
  const notice = truncationNotice(run.datasetSummary, misses.length);
  return <div className="space-y-5 card p-5">
    <div><h3 className="text-xl">{run.method}</h3><p className="text-sm text-slate-600">{run.kind} · {new Date(run.createdAt).toLocaleString()}{run.gitSha ? ` · ${run.gitSha}` : ''}</p></div>
    {scalars.length > 0 && <table className="text-sm"><tbody>{scalars.map(([key, value]) => <tr key={key}><th className="pr-6 text-left font-medium">{key}</th><td>{formatMetric(key, value)}</td></tr>)}</tbody></table>}
    {years.length > 0 && <div className="overflow-auto"><table className="w-full text-sm"><thead><tr>{YEAR_COLUMNS.map((c) => <th className="p-1 text-left" key={c}>{c}</th>)}<th className="p-1 text-left">reason</th><th className="p-1 text-left">note</th><th className="p-1 text-left">details</th></tr></thead><tbody>{years.map((row, index) => <tr key={index} data-testid="year-row" className={isUntestable(row) ? 'text-slate-600' : ''}>{YEAR_COLUMNS.map((c) => <td className="p-1" key={c}>{yearCell(row, c)}</td>)}<td className="p-1">{row.reason === undefined ? '' : safeText(row.reason)}</td><YearExtras row={row} /></tr>)}</tbody></table></div>}
    <div><h4 className="mb-2 font-medium">Misses ({misses.length})</h4>
      {notice && <p data-testid="misses-truncated" className="mb-2 rounded-xl bg-amber-50 p-2 text-sm text-amber-800">{notice}</p>}
      {misses.length === 0 ? <p className="text-sm text-slate-600">No misses recorded.</p> : <div className="overflow-auto"><table className="w-full text-sm"><thead><tr>{view.columns.map((c) => <th className="p-1 text-left" key={c}>{c}</th>)}</tr></thead><tbody>{view.rows.map((cells, index) => <tr key={index}>{cells.map((cell, i) => <td className="p-1 align-top" key={i}>{cell}</td>)}</tr>)}</tbody></table>{view.hidden > 0 && <p className="mt-2 text-sm text-slate-600">+{view.hidden} more</p>}</div>}
    </div>
  </div>;
}

function YearExtras({ row }: { row: Record<string, unknown> }) {
  const { note, counts } = yearDetails(row);
  return <><td className="p-1" data-testid="year-note">{note}</td><td className="p-1">{counts.map(([key, value]) => `${key}: ${value}`).join(' · ')}</td></>;
}
