import { Link } from 'react-router-dom'; import { useQuery } from '@tanstack/react-query'; import { getJson } from '../lib/api';
import { formatLabels, labelFor, levelLabels, share, typeLabels } from '../lib/patternLabels';

type Profile = { questions: number; currentAffairs: number; byLevel: Record<string, number>; byType: Record<string, number>; byFormat: Record<string, number>; bySubject: Record<string, number>; byYear: { year: number; questions: number; currentAffairs: number }[] };
const entries = (counts: Record<string, number>) => Object.entries(counts).sort((a, b) => b[1] - a[1]);

function Bar({ label, hint, count, total, to }: { label: string; hint?: string; count: number; total: number; to?: string }) {
  const percent = share(count, total);
  const body = <div className="py-2"><div className="flex items-baseline justify-between gap-3"><span className="font-medium">{label}</span><span className="text-sm text-slate-500">{count} · {percent}%</span></div><div className="mt-1 h-2 rounded-full bg-slate-100"><div className="h-2 rounded-full bg-saffron" style={{ width: `${Math.max(percent, 2)}%` }} /></div>{hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}</div>;
  return to ? <Link to={to} className="block rounded-lg px-2 hover:bg-slate-50">{body}</Link> : <div className="px-2">{body}</div>;
}

export function Patterns() {
  const query = useQuery({ queryKey: ['pattern-profile'], queryFn: () => getJson<Profile>('/pyqs/pattern') });
  const data = query.data;
  return <section className="space-y-8">
    <div><p className="text-sm uppercase tracking-[.2em] text-saffron">UPPCS / Prelims GS-I</p><h1 className="mt-2 text-4xl">How current affairs is asked</h1><p className="mt-3 max-w-2xl text-slate-600">We studied past papers to see which current-affairs topics UPPCS asks, and in what style. Use it to read today's news the way the exam does. Select any bar to see those questions.</p></div>
    {query.isLoading && <p>Loading…</p>}
    {query.isError && <p role="alert" className="rounded-2xl bg-red-50 p-4 text-red-700">Could not load the pattern. Please try again.</p>}
    {data && data.questions === 0 && <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-slate-500">The pattern will appear once tagged questions are published.</p>}
    {data && data.questions > 0 && <>
      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-2xl bg-white p-6"><p className="text-4xl font-bold text-sage">{share(data.currentAffairs, data.questions)}%</p><p className="mt-1 text-sm text-slate-600">of questions are current affairs ({data.currentAffairs} of {data.questions})</p></div>
        <div className="rounded-2xl bg-white p-6"><p className="text-4xl font-bold text-sage">{data.byLevel['2'] ?? 0}</p><p className="mt-1 text-sm text-slate-600">are pure current events, not static topics with a news link</p></div>
        <div className="rounded-2xl bg-white p-6"><p className="text-4xl font-bold text-sage">{data.byYear.length}</p><p className="mt-1 text-sm text-slate-600">papers studied: {data.byYear.map((y) => y.year).join(', ')}</p></div>
      </div>
      <section className="rounded-2xl bg-white p-6"><h2 className="text-2xl">By year</h2><div className="mt-2">{data.byYear.map((y) => <Bar key={y.year} label={String(y.year)} count={y.currentAffairs} total={y.questions} to={`/pyqs?year=${y.year}&currentAffairs=true`} hint={`${y.currentAffairs} of ${y.questions} questions`} />)}</div></section>
      <section className="rounded-2xl bg-white p-6"><h2 className="text-2xl">What gets asked</h2><p className="text-sm text-slate-500">Kinds of current-affairs items, as a share of current-affairs questions.</p><div className="mt-2">{entries(data.byType).map(([key, count]) => <Bar key={key} label={labelFor(typeLabels, key)} hint={typeLabels[key]?.hint} count={count} total={data.currentAffairs} to={`/pyqs?currentAffairs=true&caType=${key}`} />)}</div></section>
      <section className="rounded-2xl bg-white p-6"><h2 className="text-2xl">In which style</h2><p className="text-sm text-slate-500">How current-affairs questions are framed.</p><div className="mt-2">{entries(data.byFormat).map(([key, count]) => <Bar key={key} label={labelFor(formatLabels, key)} hint={formatLabels[key]?.hint} count={count} total={data.currentAffairs} to={`/pyqs?currentAffairs=true&format=${key}`} />)}</div></section>
      <section className="rounded-2xl bg-white p-6"><h2 className="text-2xl">In which subject</h2><div className="mt-2">{entries(data.bySubject).map(([key, count]) => <Bar key={key} label={key} count={count} total={data.currentAffairs} />)}</div></section>
      <section className="rounded-2xl bg-white p-6"><h2 className="text-2xl">How tied to the news</h2><div className="mt-2">{(['2', '1'] as const).map((level) => <Bar key={level} label={levelLabels[level]} count={data.byLevel[level] ?? 0} total={data.currentAffairs} to={`/pyqs?currentAffairs=true`} />)}</div></section>
      <p className="text-xs text-slate-500">Labels were produced with AI assistance and are still being checked by editors, so a few may be off. Past papers: answers marked unofficial or provisional follow the commission's key status shown on each question.</p>
    </>}
  </section>;
}
