import { SkeletonList } from '../components/Skeleton';
import { formatQuestion } from '../lib/questionText';
import { Link, useSearchParams } from 'react-router-dom';
import { formatLabels, labelFor, levelLabels, typeLabels } from '../lib/patternLabels'; import { useQuery } from '@tanstack/react-query'; import { getJson } from '../lib/api';
import { AnswerKeyNote } from '../components/AnswerKeyNote';
import { Localized } from '../lib/useLanguage';
type Pyq = { id: string; questionEn: string; questionHi?: string | null; options: { id: string; label: string; textEn: string; textHi?: string | null }[]; format?: string; currentAffairsLevel?: number | null; currentAffairsType?: string | null; marks?: number | null; wordLimit?: number | null; paper: { year: number; paperName: string; answerKeyKind?: string; examination: { name: string } }; subject?: { nameEn: string; nameHi?: string | null } };
const filterKeys = ['year', 'currentAffairs', 'caType', 'format'] as const;
export function Pyqs() {
  const [params, setParams] = useSearchParams();
  const value = (key: (typeof filterKeys)[number]) => params.get(key) ?? '';
  const set = (key: (typeof filterKeys)[number], next: string) => { const copy = new URLSearchParams(params); if (next) copy.set(key, next); else copy.delete(key); setParams(copy, { replace: true }); };
  const query = useQuery({ queryKey: ['pyqs', params.toString()], queryFn: () => { const q = new URLSearchParams({ page: '1', pageSize: '30' }); for (const key of filterKeys) if (value(key)) q.set(key, value(key)); return getJson<Pyq[]>(`/pyqs?${q}`); } });
  const select = 'field';
  return <section lang="en" className="space-y-6"><div><h1>Previous Year Questions</h1><p className="mt-2 text-sm text-slate-500">See <Link to="/patterns" className="text-pen underline">how current affairs is asked</Link>.</p><Link to={`/pyqs/solve${params.toString() ? `?${params}` : ''}`} className="btn-primary mt-4 w-full sm:w-auto">Start solving</Link></div>
    <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap"><input inputMode="numeric" value={value('year')} onChange={(event) => set('year', event.target.value.replace(/\D/g, '').slice(0, 4))} placeholder="Filter by year" aria-label="Year" className="field" />
      <select aria-label="Current affairs" value={value('currentAffairs')} onChange={(e) => set('currentAffairs', e.target.value)} className={select}><option value="">All questions</option><option value="true">Current affairs only</option><option value="false">Static only</option></select>
      <select aria-label="Kind of current affairs" value={value('caType')} onChange={(e) => set('caType', e.target.value)} className={select}><option value="">Any kind</option>{Object.entries(typeLabels).map(([key, label]) => <option key={key} value={key}>{label.name}</option>)}</select>
      <select aria-label="Question style" value={value('format')} onChange={(e) => set('format', e.target.value)} className={select}><option value="">Any style</option>{Object.entries(formatLabels).map(([key, label]) => <option key={key} value={key}>{label.name}</option>)}</select></div>
    {query.isLoading && <SkeletonList rows={4} label="Loading questions" />}{query.data?.length === 0 && <p className="rounded-2xl border border-dashed border-slate-300 bg-surface p-8 text-slate-500">No questions match these filters.</p>}
    <div className="space-y-4">{query.data?.map((item) => <Link to={`/pyqs/${item.id}`} key={item.id} className="card-link p-5 md:p-6"><p className="text-sm text-pen">{item.paper.year} · {item.paper.paperName} · <Localized en={item.subject?.nameEn ?? 'Unclassified'} hi={item.subject?.nameHi} /></p><AnswerKeyNote kind={item.paper.answerKeyKind} />
      <div className="mt-2 flex flex-wrap gap-2 text-xs">{item.format && item.format !== 'DESCRIPTIVE' && <span className="rounded-full bg-slate-100 px-2 py-1">{labelFor(formatLabels, item.format)}</span>}{!!item.currentAffairsLevel && <span className="rounded-full bg-mark-soft px-2 py-1">Current affairs · {levelLabels[String(item.currentAffairsLevel)]}</span>}{!!item.currentAffairsLevel && item.currentAffairsType && <span className="rounded-full bg-slate-100 px-2 py-1">{labelFor(typeLabels, item.currentAffairsType)}</span>}</div>
      {item.format === 'DESCRIPTIVE' && <p className="mt-1 text-sm text-slate-500">{[`Mains`, item.marks ? `${item.marks} marks` : '', item.wordLimit ? `${item.wordLimit} words` : ''].filter(Boolean).join(' · ')}</p>}<Localized as="h2" className="mt-2 line-clamp-4 whitespace-pre-line text-lg leading-snug md:text-xl" en={formatQuestion(item.questionEn)} hi={item.questionHi ? formatQuestion(item.questionHi) : null} /></Link>)}</div></section>;
}
import * as React from 'react';
