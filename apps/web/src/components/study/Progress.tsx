import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { SkeletonList } from '../Skeleton';
import { buildCards, loadMarks, progressBySubject } from '../../lib/study';
import { useArticles } from './useStudyArticles';

export function Progress({ month }: { month: string }) {
  const query = useArticles('', month);
  const marks = useMemo(loadMarks, []);
  const rows = useMemo(() => progressBySubject(buildCards(query.data ?? []), marks), [query.data, marks]);
  if (query.isLoading) return <SkeletonList rows={3} />;
  if (query.isError) return <p role="alert" className="rounded-2xl bg-bad-soft p-4 text-bad">Could not load your progress. Please try again.</p>;
  if (!rows.length) return <p className="rounded-2xl border border-dashed border-line bg-surface p-8 text-faint">Progress appears once you study some flashcards.</p>;
  const weak = rows.filter((row) => row.again > 0);
  return <div className="space-y-4"><p className="text-sm text-muted">{weak.length ? `Revise first: ${weak.map((row) => row.subject).join(', ')}.` : 'Nothing marked for more practice yet. Mark flashcards "Practise again" to see weak subjects here.'} Progress is saved on this device.</p>
    {rows.map((row) => { const pct = (n: number) => `${Math.round((n / row.total) * 100)}%`; return <div key={row.subject} className="card p-5"><div className="flex items-baseline justify-between gap-3"><h2 className="text-lg font-semibold">{row.subject}</h2><span className="text-sm text-faint">{row.known} known · {row.again} to practise · {row.unseen} new</span></div><div className="mt-2 flex h-2 overflow-hidden rounded-full bg-chip"><div className="bg-ok" style={{ width: pct(row.known) }} /><div className="bg-mark text-ink" style={{ width: pct(row.again) }} /></div>{row.again > 0 && <p className="mt-2 text-sm"><Link className="text-pen underline" to={`/study?tab=flashcards${month ? `&month=${month}` : ''}`}>Practise flashcards</Link></p>}</div>; })}
  </div>;
}
