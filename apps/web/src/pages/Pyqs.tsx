import { SkeletonList } from '../components/Skeleton';
import { PyqCard, PyqChips } from '../components/PyqCard';
import { Link, useSearchParams } from 'react-router-dom';
import { formatLabels, typeLabels } from '../lib/patternLabels'; import { useQuery } from '@tanstack/react-query'; import { getJson } from '../lib/api';
import { AnswerKeyNote } from '../components/AnswerKeyNote';
type Pyq = { id: string; questionEn: string; questionHi?: string; options: { id: string; label: string; textEn: string }[]; format?: string; currentAffairsLevel?: number | null; currentAffairsType?: string | null; marks?: number | null; wordLimit?: number | null; paper: { year: number; paperName: string; answerKeyKind?: string; examination: { name: string } }; subject?: { nameEn: string } };
const filterKeys = ['year', 'currentAffairs', 'caType', 'format'] as const;
export function Pyqs() {
  const [params, setParams] = useSearchParams();
  const value = (key: (typeof filterKeys)[number]) => params.get(key) ?? '';
  const set = (key: (typeof filterKeys)[number], next: string) => { const copy = new URLSearchParams(params); if (next) copy.set(key, next); else copy.delete(key); setParams(copy, { replace: true }); };
  const query = useQuery({ queryKey: ['pyqs', params.toString()], queryFn: () => { const q = new URLSearchParams({ page: '1', pageSize: '30' }); for (const key of filterKeys) if (value(key)) q.set(key, value(key)); return getJson<Pyq[]>(`/pyqs?${q}`); } });
  const select = 'field';
  return <section className="space-y-6"><div><h1>Previous Year Questions</h1><p className="mt-2 text-sm text-faint">See <Link to="/patterns" className="text-pen underline">how current affairs is asked</Link>.</p><Link to={`/pyqs/solve${params.toString() ? `?${params}` : ''}`} className="btn-primary mt-4 w-full sm:w-auto">Start solving</Link></div>
    <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap"><input inputMode="numeric" value={value('year')} onChange={(event) => set('year', event.target.value.replace(/\D/g, '').slice(0, 4))} placeholder="Filter by year" aria-label="Year" className="field" />
      <select aria-label="Current affairs" value={value('currentAffairs')} onChange={(e) => set('currentAffairs', e.target.value)} className={select}><option value="">All questions</option><option value="true">Current affairs only</option><option value="false">Static only</option></select>
      <select aria-label="Kind of current affairs" value={value('caType')} onChange={(e) => set('caType', e.target.value)} className={select}><option value="">Any kind</option>{Object.entries(typeLabels).map(([key, label]) => <option key={key} value={key}>{label.name}</option>)}</select>
      <select aria-label="Question style" value={value('format')} onChange={(e) => set('format', e.target.value)} className={select}><option value="">Any style</option>{Object.entries(formatLabels).map(([key, label]) => <option key={key} value={key}>{label.name}</option>)}</select></div>
    {query.isLoading && <SkeletonList rows={4} label="Loading questions" />}{query.data?.length === 0 && <p className="rounded-2xl border border-dashed border-line bg-surface p-8 text-faint">No questions match these filters.</p>}
    <div className="space-y-4">{query.data?.map((item) => <PyqCard key={item.id} id={item.id} variant="list" paperLine={<>{item.paper.year} · {item.paper.paperName} · {item.subject?.nameEn ?? 'Unclassified'}</>} note={<AnswerKeyNote kind={item.paper.answerKeyKind} />}
      chips={<PyqChips format={item.format} level={item.currentAffairsLevel} type={item.currentAffairsType} levelPrefix="Current affairs · " />}
      detail={item.format === 'DESCRIPTIVE' && <p className="mt-1 text-sm text-faint">{[`Mains`, item.marks ? `${item.marks} marks` : '', item.wordLimit ? `${item.wordLimit} words` : ''].filter(Boolean).join(' · ')}</p>} text={item.questionEn} />)}</div></section>;
}
import * as React from 'react';
