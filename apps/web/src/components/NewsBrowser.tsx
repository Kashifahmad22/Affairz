import { SkeletonList } from '../components/Skeleton';
import * as React from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { apiRequest } from '../lib/api';
import { formatLabels, labelFor, typeLabels } from '../lib/patternLabels';
import { monthLabel, useMonths, useSubjects } from '../lib/months';
import { applyFilter, dayMonthYear, dayOfMonth, isIsoDate, isPaperKey, longDate, newsQuery, paperName, SOURCE_OPTIONS, useDays, useEdition, weekdayShort, type FilterKey } from '../lib/editions';

export type NewsItem = { id: string; sourceName?: string; headlineEn: string; headlineHi?: string | null; summaryEn: string; publishedAt: string; category?: string | null; caType?: string | null; likelyFormats?: string[]; subjects: { subject: { id?: string; nameEn: string } }[]; _count?: { practiceQuestions: number } };
const keys = ['source', 'month', 'date', 'subjectId', 'caType', 'format', 'search'] as const satisfies readonly FilterKey[];

/** Current-affairs list with filters kept in the page address, so a filtered view can be shared or linked to. */
export function NewsBrowser({ language, limit, showSearch = false }: { language: 'en' | 'hi'; limit: number; showSearch?: boolean }) {
  const [params, setParams] = useSearchParams();
  const get = (key: (typeof keys)[number]) => params.get(key) ?? '';
  const set = (key: (typeof keys)[number], value: string) => setParams(applyFilter(params, key, value), { replace: true });
  const subjects = useSubjects();
  const page = Math.max(Number(params.get('page')) || 1, 1);
  const query = useQuery({ queryKey: ['news-browser', params.toString(), limit], placeholderData: (previous) => previous, queryFn: () => apiRequest<NewsItem[]>(`/news?${newsQuery(params, page, limit)}`) });
  const goTo = (next: number) => { const q = new URLSearchParams(params); if (next > 1) q.set('page', String(next)); else q.delete('page'); setParams(q, { replace: true }); window.scrollTo({ top: 0 }); };
  const source = get('source');
  const date = isIsoDate(get('date')) ? get('date') : '';
  const month = get('month');
  const months = useMonths(source);
  const days = useDays(month, source);
  const select = 'field';
  const filtered = keys.some((key) => key !== 'search' && get(key));
  return <div className="space-y-4">
    <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
      {showSearch && <input value={get('search')} onChange={(event) => set('search', event.target.value)} aria-label="Search" placeholder={language === 'en' ? 'Search verified articles' : 'सत्यापित लेख खोजें'} type="search" className="field col-span-2 min-w-[14rem] flex-1 sm:w-auto" />}
      <SourceChips value={source} onChange={(value) => set('source', value)} />
      <select aria-label="Month" value={get('month')} onChange={(e) => set('month', e.target.value)} className={select}><option value="">All months</option>{months.data?.map((m) => <option key={m.month} value={m.month}>{monthLabel(m.month)} ({m.articles})</option>)}</select>
      <select aria-label="Subject" value={get('subjectId')} onChange={(e) => set('subjectId', e.target.value)} className={select}><option value="">All subjects</option>{subjects.data?.map((subject) => <option key={subject.id} value={subject.id}>{subject.nameEn}</option>)}</select>
      <select aria-label="Kind of item" value={get('caType')} onChange={(e) => set('caType', e.target.value)} className={select}><option value="">Any kind</option>{Object.entries(typeLabels).map(([key, label]) => <option key={key} value={key}>{label.name}</option>)}</select>
      <select aria-label="Likely asked as" value={get('format')} onChange={(e) => set('format', e.target.value)} className={`${select} sm:col-span-1`}><option value="">Any question style</option>{Object.entries(formatLabels).map(([key, label]) => <option key={key} value={key}>{label.name}</option>)}</select>
      {filtered && <button onClick={() => setParams(new URLSearchParams(), { replace: true })} className="min-h-[44px] rounded-xl px-3 text-sm font-medium text-pen underline">Clear</button>}
    </div>
    {month && <DayStrip days={days} selected={date} month={month} onPick={(value) => set('date', value)} />}
    {date && isPaperKey(source) && <EditionHeader paper={source} date={date} total={query.data?.meta?.total} />}
    {query.isLoading && <SkeletonList rows={4} label="Loading articles" />}
    {query.isError && <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-700">Unable to load current affairs.</p>}
    {query.data && <p className="text-sm text-slate-600" aria-live="polite">{query.data.meta?.total ?? query.data.data.length} article{(query.data.meta?.total ?? query.data.data.length) === 1 ? '' : 's'}{date ? ` on ${dayMonthYear(date)}` : get('month') ? ` in ${monthLabel(get('month'))}` : ''}{source ? ` · ${paperName(source)}` : ''}{(query.data.meta?.totalPages ?? 1) > 1 ? ` · page ${page} of ${query.data.meta?.totalPages}` : ''}</p>}
    {query.data?.data.length === 0 && <p className="rounded-2xl border border-dashed border-slate-300 bg-surface p-8 text-center text-slate-500">{filtered || get('search') ? 'Nothing matches these filters.' : 'Verified content will appear here once it is published.'}</p>}
    <div className="grid gap-4 md:grid-cols-2">{query.data?.data.map((item) => <NewsCard key={item.id} item={item} language={language} />)}</div>
    {(query.data?.meta?.totalPages ?? 1) > 1 && <nav aria-label="Pages" className="flex items-center justify-between gap-3"><button type="button" disabled={page <= 1} onClick={() => goTo(page - 1)} className="btn-ghost disabled:opacity-40">Previous</button><span className="text-sm text-slate-600">Page {page} of {query.data?.meta?.totalPages}</span><button type="button" disabled={page >= (query.data?.meta?.totalPages ?? 1)} onClick={() => goTo(page + 1)} className="btn-ghost disabled:opacity-40">Next</button></nav>}
  </div>;
}

export function NewsCard({ item, language }: { item: NewsItem; language: 'en' | 'hi' }) {
  const practice = item._count?.practiceQuestions ?? 0;
  return <Link to={`/news/${item.id}`} className="card-link flex flex-col p-5 md:p-6">
    <p className="text-xs font-semibold text-pen">{item.sourceName ? `${item.sourceName} · ` : ''}{item.subjects[0]?.subject.nameEn ?? item.category ?? 'UPPCS'}{item.caType ? ` · ${labelFor(typeLabels, item.caType)}` : ''}</p>
    <h3 className="mt-3 text-xl leading-snug">{language === 'hi' && item.headlineHi ? item.headlineHi : item.headlineEn}</h3>
    <p className="mt-2 line-clamp-3 text-sm text-slate-600">{item.summaryEn}</p>
    {!!item.likelyFormats?.length && <div className="mt-4 flex flex-wrap items-center gap-2 text-xs"><span className="text-slate-500">Likely asked as</span>{item.likelyFormats.map((format) => <span key={format} className="rounded-full bg-mark-soft px-2 py-1">{labelFor(formatLabels, format)}</span>)}</div>}
    <div className="mt-4 flex items-center justify-between text-xs text-slate-600"><time>{new Date(item.publishedAt).toLocaleDateString()}</time>{practice > 0 && <span className="rounded-full bg-pen-soft px-2 py-1 text-pen">{practice} practice question{practice > 1 ? 's' : ''}</span>}</div>
  </Link>;
}

/** Which source's news to show. A row of 44px toggle buttons that scrolls sideways on a phone. */
function SourceChips({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return <div role="group" aria-label="Source" className="rail col-span-2 sm:col-span-1">
    {SOURCE_OPTIONS.map((option) => <button key={option.key} type="button" aria-pressed={value === option.key} onClick={() => onChange(option.key)}
      className={`inline-flex min-h-[44px] items-center whitespace-nowrap rounded-full border px-4 text-sm font-semibold transition duration-150 active:scale-[0.97] ${value === option.key ? 'border-pen bg-pen text-on-accent' : 'border-edge bg-surface text-ink hover:border-pen hover:bg-raised'}`}>{option.label}</button>)}
  </div>;
}

/** The days of the chosen month that have news (for the chosen paper), newest first: pick one to see that day's edition. */
function DayStrip({ days, selected, month, onPick }: { days: ReturnType<typeof useDays>; selected: string; month: string; onPick: (value: string) => void }) {
  if (days.isLoading) return <div role="status" aria-label="Loading days" className="rail"><span className="sr-only">Loading days…</span>{[0, 1, 2, 3, 4, 5].map((i) => <div key={i} aria-hidden="true" className="skeleton h-[60px] w-[52px]" />)}</div>;
  if (days.isError) return <p role="alert" className="text-sm text-bad">Could not load the days of {monthLabel(month)}.</p>;
  if (!days.data?.length) return <p className="text-sm text-slate-600">No days with news in {monthLabel(month)}{' '}for this source yet.</p>;
  return <div role="group" aria-label={`Days in ${monthLabel(month)}`} className="rail">
    <button type="button" aria-pressed={!selected} onClick={() => onPick('')} className={`flex min-h-[60px] min-w-[64px] flex-col items-center justify-center rounded-xl border px-3 text-sm font-semibold transition duration-150 active:scale-[0.97] ${!selected ? 'border-pen bg-pen text-on-accent' : 'border-edge bg-surface text-ink hover:border-pen'}`}>All days</button>
    {days.data.map((day) => <button key={day.date} type="button" aria-pressed={selected === day.date} aria-label={`${longDate(day.date)}, ${day.articles} article${day.articles === 1 ? '' : 's'}`} onClick={() => onPick(day.date)}
      className={`flex min-h-[60px] min-w-[52px] flex-col items-center justify-center rounded-xl border px-2 transition duration-150 active:scale-[0.97] ${selected === day.date ? 'border-pen bg-pen text-on-accent' : 'border-edge bg-surface text-ink hover:border-pen hover:bg-raised'}`}>
      <span className="text-xs font-medium opacity-80">{weekdayShort(day.date)}</span><span className="num text-lg font-bold leading-none">{dayOfMonth(day.date)}</span><span className="num text-[11px] opacity-80">{day.articles}</span>
    </button>)}
  </div>;
}

/** Shown when one paper and one day are chosen: names the edition and opens its brief (snapshot, traps, Mains practice, quick recall). */
function EditionHeader({ paper, date, total }: { paper: string; date: string; total?: number }) {
  const edition = useEdition(paper, date);
  const data = edition.data;
  return <section aria-label={`${paperName(paper)} edition of ${dayMonthYear(date)}`} className="card border-pen/40 p-5 md:p-6">
    <h2 className="text-xl md:text-2xl">{paperName(paper)}{data?.editionLabel ? ` · ${data.editionLabel}` : ''}</h2>
    <p className="mt-1 text-sm text-slate-600">{longDate(date)}{typeof total === 'number' ? ` · ${total} article${total === 1 ? '' : 's'}` : ''}{data ? ` · ${data.counts.practiceQuestions} practice question${data.counts.practiceQuestions === 1 ? '' : 's'}` : ''}</p>
    {edition.isLoading && <div className="mt-4 space-y-2" role="status" aria-label="Loading the daily brief"><div className="skeleton h-4 w-4/5" /><div className="skeleton h-4 w-3/5" /></div>}
    {edition.isError && <p role="alert" className="mt-3 text-sm text-bad">Could not load the daily brief.</p>}
    {data && <>
      <p className="mt-4 text-sm font-semibold">Must-know today</p>
      <ol className="mt-2 list-decimal space-y-2 pl-5 text-sm">{data.snapshot.slice(0, 5).map((item) => <li key={item.line}><span className="mr-1 inline-block rounded-full bg-mark-soft px-2 py-0.5 text-xs font-semibold">{item.paper}</span>{item.articleId ? <Link to={`/news/${item.articleId}`} className="text-pen underline-offset-2 hover:underline">{item.line}</Link> : item.line}</li>)}</ol>
      <Link to={`/news/edition/${paper}/${date}`} className="btn-primary mt-5">Open the daily brief</Link>
    </>}
    {edition.data === null && <p className="mt-3 text-sm text-slate-600">This edition has articles but no daily brief yet.</p>}
  </section>;
}
