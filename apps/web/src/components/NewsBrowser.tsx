import * as React from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { getJson } from '../lib/api';
import { formatLabels, labelFor, typeLabels } from '../lib/patternLabels';

export type NewsItem = { id: string; headlineEn: string; headlineHi?: string | null; summaryEn: string; publishedAt: string; category?: string | null; caType?: string | null; likelyFormats?: string[]; subjects: { subject: { id?: string; nameEn: string } }[]; _count?: { practiceQuestions: number } };
type Subject = { id: string; nameEn: string };
const keys = ['subjectId', 'caType', 'format', 'search'] as const;

/** Current-affairs list with filters kept in the page address, so a filtered view can be shared or linked to. */
export function NewsBrowser({ language, limit, showSearch = false }: { language: 'en' | 'hi'; limit: number; showSearch?: boolean }) {
  const [params, setParams] = useSearchParams();
  const get = (key: (typeof keys)[number]) => params.get(key) ?? '';
  const set = (key: (typeof keys)[number], value: string) => { const next = new URLSearchParams(params); if (value) next.set(key, value); else next.delete(key); setParams(next, { replace: true }); };
  const subjects = useQuery({ queryKey: ['catalog-subjects'], queryFn: () => getJson<Subject[]>('/catalog/subjects'), staleTime: 300000 });
  const query = useQuery({ queryKey: ['news-browser', params.toString(), limit], queryFn: () => { const q = new URLSearchParams({ page: '1', pageSize: String(limit) }); for (const key of keys) if (get(key)) q.set(key, get(key)); return getJson<NewsItem[]>(`/news?${q}`); } });
  const select = 'rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm';
  const filtered = keys.some((key) => key !== 'search' && get(key));
  return <div className="space-y-4">
    <div className="flex flex-wrap gap-2">
      {showSearch && <input value={get('search')} onChange={(event) => set('search', event.target.value)} aria-label="Search" placeholder={language === 'en' ? 'Search verified articles' : 'सत्यापित लेख खोजें'} className="min-w-[14rem] flex-1 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm outline-none focus:border-sage" />}
      <select aria-label="Subject" value={get('subjectId')} onChange={(e) => set('subjectId', e.target.value)} className={select}><option value="">All subjects</option>{subjects.data?.map((subject) => <option key={subject.id} value={subject.id}>{subject.nameEn}</option>)}</select>
      <select aria-label="Kind of item" value={get('caType')} onChange={(e) => set('caType', e.target.value)} className={select}><option value="">Any kind</option>{Object.entries(typeLabels).map(([key, label]) => <option key={key} value={key}>{label.name}</option>)}</select>
      <select aria-label="Likely asked as" value={get('format')} onChange={(e) => set('format', e.target.value)} className={select}><option value="">Any question style</option>{Object.entries(formatLabels).map(([key, label]) => <option key={key} value={key}>{label.name}</option>)}</select>
      {filtered && <button onClick={() => setParams(new URLSearchParams(), { replace: true })} className="rounded-xl px-3 py-2 text-sm text-sage underline">Clear</button>}
    </div>
    {query.isLoading && <p className="text-slate-500">Loading…</p>}
    {query.isError && <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-700">Unable to load current affairs.</p>}
    {query.data?.length === 0 && <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-slate-500">{filtered || get('search') ? 'Nothing matches these filters.' : 'Verified content will appear here once it is published.'}</p>}
    <div className="grid gap-4 md:grid-cols-2">{query.data?.map((item) => <NewsCard key={item.id} item={item} language={language} />)}</div>
  </div>;
}

export function NewsCard({ item, language }: { item: NewsItem; language: 'en' | 'hi' }) {
  const practice = item._count?.practiceQuestions ?? 0;
  return <Link to={`/news/${item.id}`} className="flex flex-col rounded-2xl bg-white p-6 shadow-sm transition hover:-translate-y-0.5">
    <p className="text-xs uppercase tracking-widest text-sage">{item.subjects[0]?.subject.nameEn ?? item.category ?? 'UPPCS'}{item.caType ? ` · ${labelFor(typeLabels, item.caType)}` : ''}</p>
    <h3 className="mt-3 text-xl leading-snug">{language === 'hi' && item.headlineHi ? item.headlineHi : item.headlineEn}</h3>
    <p className="mt-2 line-clamp-3 text-sm text-slate-600">{item.summaryEn}</p>
    {!!item.likelyFormats?.length && <div className="mt-4 flex flex-wrap items-center gap-2 text-xs"><span className="text-slate-500">Likely asked as</span>{item.likelyFormats.map((format) => <span key={format} className="rounded-full bg-saffron/20 px-2 py-1">{labelFor(formatLabels, format)}</span>)}</div>}
    <div className="mt-4 flex items-center justify-between text-xs text-slate-400"><time>{new Date(item.publishedAt).toLocaleDateString()}</time>{practice > 0 && <span className="rounded-full bg-sage/10 px-2 py-1 text-sage">{practice} practice question{practice > 1 ? 's' : ''}</span>}</div>
  </Link>;
}
