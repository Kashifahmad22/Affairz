import * as React from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { apiRequest } from '../lib/api';
import { formatLabels, labelFor, typeLabels } from '../lib/patternLabels';
import { monthLabel, useMonths } from '../lib/months';

export type NewsItem = { id: string; headlineEn: string; headlineHi?: string | null; summaryEn: string; publishedAt: string; category?: string | null; caType?: string | null; likelyFormats?: string[]; subjects: { subject: { id?: string; nameEn: string } }[]; _count?: { practiceQuestions: number } };
type Subject = { id: string; nameEn: string };
const keys = ['month', 'subjectId', 'caType', 'format', 'search'] as const;

/** Current-affairs list with filters kept in the page address, so a filtered view can be shared or linked to. */
export function NewsBrowser({ language, limit, showSearch = false }: { language: 'en' | 'hi'; limit: number; showSearch?: boolean }) {
  const [params, setParams] = useSearchParams();
  const get = (key: (typeof keys)[number]) => params.get(key) ?? '';
  const set = (key: (typeof keys)[number], value: string) => { const next = new URLSearchParams(params); next.delete('page'); if (value) next.set(key, value); else next.delete(key); setParams(next, { replace: true }); };
  const subjects = useQuery({ queryKey: ['catalog-subjects'], queryFn: async () => (await apiRequest<Subject[]>('/catalog/subjects')).data, staleTime: 300000 });
  const page = Math.max(Number(params.get('page')) || 1, 1);
  const query = useQuery({ queryKey: ['news-browser', params.toString(), limit], placeholderData: (previous) => previous, queryFn: () => { const q = new URLSearchParams({ page: String(page), pageSize: String(limit) }); for (const key of keys) if (get(key)) q.set(key, get(key)); return apiRequest<NewsItem[]>(`/news?${q}`); } });
  const goTo = (next: number) => { const q = new URLSearchParams(params); if (next > 1) q.set('page', String(next)); else q.delete('page'); setParams(q, { replace: true }); window.scrollTo({ top: 0 }); };
  const months = useMonths();
  const select = 'field';
  const filtered = keys.some((key) => key !== 'search' && get(key));
  return <div className="space-y-4">
    <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
      {showSearch && <input value={get('search')} onChange={(event) => set('search', event.target.value)} aria-label="Search" placeholder={language === 'en' ? 'Search verified articles' : 'सत्यापित लेख खोजें'} type="search" className="field col-span-2 min-w-[14rem] flex-1 sm:w-auto" />}
      <select aria-label="Month" value={get('month')} onChange={(e) => set('month', e.target.value)} className={select}><option value="">All months</option>{months.data?.map((m) => <option key={m.month} value={m.month}>{monthLabel(m.month)} ({m.articles})</option>)}</select>
      <select aria-label="Subject" value={get('subjectId')} onChange={(e) => set('subjectId', e.target.value)} className={select}><option value="">All subjects</option>{subjects.data?.map((subject) => <option key={subject.id} value={subject.id}>{subject.nameEn}</option>)}</select>
      <select aria-label="Kind of item" value={get('caType')} onChange={(e) => set('caType', e.target.value)} className={select}><option value="">Any kind</option>{Object.entries(typeLabels).map(([key, label]) => <option key={key} value={key}>{label.name}</option>)}</select>
      <select aria-label="Likely asked as" value={get('format')} onChange={(e) => set('format', e.target.value)} className={`${select} col-span-2 sm:col-span-1`}><option value="">Any question style</option>{Object.entries(formatLabels).map(([key, label]) => <option key={key} value={key}>{label.name}</option>)}</select>
      {filtered && <button onClick={() => setParams(new URLSearchParams(), { replace: true })} className="min-h-[44px] rounded-xl px-3 text-sm font-medium text-pen underline">Clear</button>}
    </div>
    {query.isLoading && <p className="text-slate-500">Loading…</p>}
    {query.isError && <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-700">Unable to load current affairs.</p>}
    {query.data && <p className="text-sm text-slate-600" aria-live="polite">{query.data.meta?.total ?? query.data.data.length} article{(query.data.meta?.total ?? query.data.data.length) === 1 ? '' : 's'}{get('month') ? ` in ${monthLabel(get('month'))}` : ''}{(query.data.meta?.totalPages ?? 1) > 1 ? ` · page ${page} of ${query.data.meta?.totalPages}` : ''}</p>}
    {query.data?.data.length === 0 && <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-slate-500">{filtered || get('search') ? 'Nothing matches these filters.' : 'Verified content will appear here once it is published.'}</p>}
    <div className="grid gap-4 md:grid-cols-2">{query.data?.data.map((item) => <NewsCard key={item.id} item={item} language={language} />)}</div>
    {(query.data?.meta?.totalPages ?? 1) > 1 && <nav aria-label="Pages" className="flex items-center justify-between gap-3"><button type="button" disabled={page <= 1} onClick={() => goTo(page - 1)} className="btn-ghost disabled:opacity-40">Previous</button><span className="text-sm text-slate-600">Page {page} of {query.data?.meta?.totalPages}</span><button type="button" disabled={page >= (query.data?.meta?.totalPages ?? 1)} onClick={() => goTo(page + 1)} className="btn-ghost disabled:opacity-40">Next</button></nav>}
  </div>;
}

export function NewsCard({ item, language }: { item: NewsItem; language: 'en' | 'hi' }) {
  const practice = item._count?.practiceQuestions ?? 0;
  return <Link to={`/news/${item.id}`} className="card flex flex-col p-5 transition-colors hover:border-pen md:p-6">
    <p className="text-xs font-semibold text-pen">{item.subjects[0]?.subject.nameEn ?? item.category ?? 'UPPCS'}{item.caType ? ` · ${labelFor(typeLabels, item.caType)}` : ''}</p>
    <h3 className="mt-3 text-xl leading-snug">{language === 'hi' && item.headlineHi ? item.headlineHi : item.headlineEn}</h3>
    <p className="mt-2 line-clamp-3 text-sm text-slate-600">{item.summaryEn}</p>
    {!!item.likelyFormats?.length && <div className="mt-4 flex flex-wrap items-center gap-2 text-xs"><span className="text-slate-500">Likely asked as</span>{item.likelyFormats.map((format) => <span key={format} className="rounded-full bg-mark/40 px-2 py-1">{labelFor(formatLabels, format)}</span>)}</div>}
    <div className="mt-4 flex items-center justify-between text-xs text-slate-600"><time>{new Date(item.publishedAt).toLocaleDateString()}</time>{practice > 0 && <span className="rounded-full bg-pen/10 px-2 py-1 text-pen">{practice} practice question{practice > 1 ? 's' : ''}</span>}</div>
  </Link>;
}
