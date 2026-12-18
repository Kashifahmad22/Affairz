import { SkeletonList } from '../components/Skeleton';
import * as React from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { apiRequest } from '../lib/api';
import { EnglishTag } from '../lib/useLanguage'; import { pick } from '../lib/language'; import { translations } from '../i18n';
import { formatLabels, labelFor, typeLabels } from '../lib/patternLabels';
import { monthLabel, useMonths, useSubjects } from '../lib/months';
import { applyFilter, dayMonthYear, dayOfMonth, isIsoDate, isPaperKey, longDate, newsQuery, paperName, useDays, useEdition, weekdayShort, type FilterKey } from '../lib/editions';

export type NewsItem = { id: string; sourceName?: string; headlineEn: string; headlineHi?: string | null; summaryEn: string; summaryHi?: string | null; publishedAt: string; category?: string | null; caType?: string | null; likelyFormats?: string[]; subjects: { subject: { id?: string; nameEn: string } }[]; _count?: { practiceQuestions: number } };
const keys = ['source', 'month', 'date', 'subjectId', 'caType', 'format', 'search'] as const satisfies readonly FilterKey[];

const PAPER_TABS = [
  { key: '', label: 'All' },
  { key: 'the-hindu', label: 'The Hindu' },
  { key: 'the-indian-express', label: 'Indian Express' },
  { key: 'magazines', label: 'Magazines' },
] as const;
const MORE = ['subjectId', 'caType', 'format'] as const;
const Icon = ({ d, className = 'h-4 w-4' }: { d: string; className?: string }) => <svg aria-hidden="true" viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>;
const ICONS = { search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm10 2-4.3-4.3', filter: 'M3 5h18M6 12h12M10 19h4', close: 'M6 6l12 12M18 6 6 18', cal: 'M7 3v4m10-4v4M4 9h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z', check: 'M5 12l4 4 10-10', chev: 'm6 9 6 6 6-6' };

/** Current-affairs list with filters kept in the page address, so a filtered view can be shared or linked to. */
export function NewsBrowser({ language, limit, showSearch = false, compact = false }: { language: 'en' | 'hi'; limit: number; showSearch?: boolean; compact?: boolean }) {
  const [params, setParams] = useSearchParams();
  const get = (key: (typeof keys)[number]) => (compact ? '' : params.get(key) ?? '');
  const set = (key: (typeof keys)[number], value: string) => setParams(applyFilter(params, key, value), { replace: true });
  const subjects = useSubjects();
  const page = compact ? 1 : Math.max(Number(params.get('page')) || 1, 1);
  const effective = compact ? new URLSearchParams() : params;
  const query = useQuery({ queryKey: ['news-browser', effective.toString(), limit], placeholderData: (previous) => previous, queryFn: () => apiRequest<NewsItem[]>(`/news?${newsQuery(effective, page, limit)}`) });
  const goTo = (next: number) => { const q = new URLSearchParams(params); if (next > 1) q.set('page', String(next)); else q.delete('page'); setParams(q, { replace: true }); window.scrollTo({ top: 0 }); };
  const source = get('source');
  const date = isIsoDate(get('date')) ? get('date') : '';
  const month = get('month');
  const months = useMonths(source);
  const days = useDays(month, source);
  const moreActive = MORE.filter((key) => get(key)).length;
  const [moreOpen, setMoreOpen] = React.useState(false);
  const showMore = moreOpen || moreActive > 0;
  const filtered = keys.some((key) => key !== 'search' && get(key));
  const total = query.data?.meta?.total ?? query.data?.data.length ?? 0;
  const subjectName = subjects.data?.find((subject) => subject.id === get('subjectId'))?.nameEn;
  const active: { key: (typeof keys)[number]; label: string }[] = [
    ...(source ? [{ key: 'source' as const, label: paperName(source) }] : []),
    ...(month && !date ? [{ key: 'month' as const, label: monthLabel(month) }] : []),
    ...(date ? [{ key: 'date' as const, label: dayMonthYear(date) }] : []),
    ...(get('subjectId') ? [{ key: 'subjectId' as const, label: subjectName ?? 'Subject' }] : []),
    ...(get('caType') ? [{ key: 'caType' as const, label: labelFor(typeLabels, get('caType')) }] : []),
    ...(get('format') ? [{ key: 'format' as const, label: labelFor(formatLabels, get('format')) }] : []),
  ];
  const groups = React.useMemo(() => {
    const map = new Map<string, NewsItem[]>();
    for (const item of query.data?.data ?? []) { const day = item.publishedAt.slice(0, 10); map.set(day, [...(map.get(day) ?? []), item]); }
    return [...map.entries()];
  }, [query.data]);
  const grid = 'grid gap-3 md:grid-cols-2 md:gap-4';
  // From 1280px up the day groups flow into two balanced columns, so single-article days no longer leave half the page empty; compact (dashboard) and phone/tablet layouts are unchanged.
  const feedGrid = `${grid} xl:grid-cols-1`;
  if (compact) return <div className="space-y-3">
    {query.isLoading && <SkeletonList rows={3} label="Loading articles" />}
    {query.isError && <p role="alert" className="card p-4 text-bad">Unable to load current affairs.</p>}
    <div className={grid}>{query.data?.data.map((item) => <NewsCard key={item.id} item={item} language={language} showDate />)}</div>
  </div>;
  return <div className="space-y-5">
    <div className="space-y-4">
      {showSearch && <div className="relative"><Icon d={ICONS.search} className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-500" /><input value={get('search')} onChange={(event) => set('search', event.target.value)} aria-label="Search" placeholder={translations[language].searchPlaceholder} type="search" className="field !w-full pl-11" /></div>}
      <div><p className="mb-1.5 text-sm font-semibold text-slate-600">Newspaper or magazine</p><PaperTabs value={source} onChange={(value) => set('source', value)} /></div>
      <div>
        <p className="mb-1.5 text-sm font-semibold text-slate-600">Date</p>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[12rem] flex-1 sm:flex-none"><Icon d={ICONS.cal} className="pointer-events-none absolute left-3.5 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-slate-500" /><select aria-label="Month" value={month} onChange={(e) => set('month', e.target.value)} className="field !w-full pl-10 sm:!w-56"><option value="">Any month</option>{months.data?.map((m) => <option key={m.month} value={m.month}>{monthLabel(m.month)} ({m.articles})</option>)}</select></div>
          <button type="button" aria-expanded={showMore} aria-controls="more-filters" onClick={() => setMoreOpen((open) => !open)} className="btn-ghost min-h-[44px] gap-2 px-4 text-sm"><Icon d={ICONS.filter} />Topic filters{moreActive > 0 && <span className="num grid h-5 min-w-[1.25rem] place-items-center rounded-full bg-pen px-1 text-xs font-bold text-on-accent">{moreActive}</span>}</button>
        </div>
        {month && <div className="mt-3"><DayStrip days={days} selected={date} month={month} onPick={(value) => set('date', value)} /></div>}
      </div>
      {showMore && <div id="more-filters" className="card grid gap-3 p-4 sm:grid-cols-3">
        <label className="block text-sm font-semibold text-slate-600">Subject<select aria-label="Subject" value={get('subjectId')} onChange={(e) => set('subjectId', e.target.value)} className="field mt-1.5 !w-full"><option value="">All subjects</option>{subjects.data?.map((subject) => <option key={subject.id} value={subject.id}>{subject.nameEn}</option>)}</select></label>
        <label className="block text-sm font-semibold text-slate-600">Kind of news<select aria-label="Kind of item" value={get('caType')} onChange={(e) => set('caType', e.target.value)} className="field mt-1.5 !w-full"><option value="">Any kind</option>{Object.entries(typeLabels).map(([key, label]) => <option key={key} value={key}>{label.name}</option>)}</select></label>
        <label className="block text-sm font-semibold text-slate-600">How it may be asked<select aria-label="Likely asked as" value={get('format')} onChange={(e) => set('format', e.target.value)} className="field mt-1.5 !w-full"><option value="">Any question style</option>{Object.entries(formatLabels).map(([key, label]) => <option key={key} value={key}>{label.name}</option>)}</select></label>
      </div>}
      {active.length > 0 && <div className="flex flex-wrap items-center gap-2" aria-label="Active filters">
        {active.map((item) => <button key={item.key} type="button" onClick={() => set(item.key, '')} aria-label={`Remove filter ${item.label}`} className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-pen-soft px-3 text-sm font-semibold text-pen transition active:scale-[0.97]">{item.label}<Icon d={ICONS.close} className="h-3.5 w-3.5" /></button>)}
        <button type="button" onClick={() => setParams(new URLSearchParams(get('search') ? { search: get('search') } : {}), { replace: true })} className="min-h-[40px] px-2 text-sm font-semibold text-slate-600 underline underline-offset-4 hover:text-pen">Clear all</button>
      </div>}
    </div>
    {date && isPaperKey(source) && <EditionHeader paper={source} date={date} total={query.data?.meta?.total} />}
    {query.isLoading && <SkeletonList rows={4} label="Loading articles" />}
    {query.isError && <p role="alert" className="card p-4 text-bad">Unable to load current affairs.</p>}
    {query.data && <p className="text-sm text-slate-600" aria-live="polite"><span className="num font-semibold text-ink">{total}</span> article{total === 1 ? '' : 's'}{date ? ` on ${dayMonthYear(date)}` : month ? ` in ${monthLabel(month)}` : ''}{source ? ` from ${paperName(source)}` : ''}{(query.data.meta?.totalPages ?? 1) > 1 ? ` · page ${page} of ${query.data.meta?.totalPages}` : ''}</p>}
    {query.data?.data.length === 0 && <div className="card border-dashed p-8 text-center"><p className="font-display text-lg font-bold">{filtered || get('search') ? 'Nothing matches these filters' : 'Nothing published yet'}</p><p className="mt-1 text-sm text-slate-600">{filtered || get('search') ? 'Try a different day or paper, or remove a filter.' : 'Verified content will appear here once it is published.'}</p>{(filtered || get('search')) && <button type="button" onClick={() => setParams(new URLSearchParams(), { replace: true })} className="btn-primary mt-4">Clear all filters</button>}</div>}
    <div className="space-y-6 xl:block xl:columns-2 xl:gap-10 xl:space-y-0">
      {groups.map(([day, items]) => <section key={day} aria-label={longDate(day)} className="xl:mb-8 xl:break-inside-avoid">
        {!date && <h2 className="mb-3 flex items-baseline gap-3 text-base font-semibold text-slate-600"><span className="font-display text-lg font-bold text-ink">{weekdayShort(day)}, {dayMonthYear(day)}</span><span className="num text-sm">{items.length} article{items.length === 1 ? '' : 's'}</span><span aria-hidden="true" className="h-px flex-1 bg-line" /></h2>}
        <div className={feedGrid}>{items.map((item) => <NewsCard key={item.id} item={item} language={language} hideSource={isPaperKey(source)} />)}</div>
      </section>)}
    </div>
    {(query.data?.meta?.totalPages ?? 1) > 1 && <nav aria-label="Pages" className="flex items-center justify-between gap-3"><button type="button" disabled={page <= 1} onClick={() => goTo(page - 1)} className="btn-ghost disabled:opacity-40">Previous</button><span className="text-sm text-slate-600">Page {page} of {query.data?.meta?.totalPages}</span><button type="button" disabled={page >= (query.data?.meta?.totalPages ?? 1)} onClick={() => goTo(page + 1)} className="btn-ghost disabled:opacity-40">Next</button></nav>}
  </div>;
}

/** One article in the feed: where it is from and its subject, the headline, a two-line summary, then how it may be asked and the practice on offer. */
export function NewsCard({ item, language, showDate = false, hideSource = false }: { item: NewsItem; language: 'en' | 'hi'; showDate?: boolean; hideSource?: boolean }) {
  const practice = item._count?.practiceQuestions ?? 0;
  const style = item.likelyFormats?.[0];
  const headline = pick(language, item.headlineEn, item.headlineHi); const summary = pick(language, item.summaryEn, item.summaryHi);
  return <Link to={`/news/${item.id}`} className="card-link flex h-full flex-col p-4 md:p-5">
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">{!hideSource && <span className="rounded-full bg-[rgb(var(--c-chip))] px-2.5 py-1 font-semibold text-ink">{item.sourceName ?? 'Affairz'}</span>}<span className="font-medium text-slate-600">{item.subjects[0]?.subject.nameEn ?? item.category ?? 'UPPCS'}{item.caType ? ` · ${labelFor(typeLabels, item.caType)}` : ''}</span></div>
    <h3 lang={headline.lang} className="mt-3 text-lg leading-snug md:text-xl">{headline.text}{headline.fellBack && <EnglishTag />}</h3>
    <p lang={summary.lang} className="mt-2 line-clamp-2 text-sm text-slate-600">{summary.text}{summary.fellBack && <EnglishTag />}</p>
    <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-4 text-xs">
      <span className="text-slate-600">{style ? <>Asked as <span className="font-semibold text-ink">{labelFor(formatLabels, style)}</span></> : showDate ? <time>{new Date(item.publishedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</time> : null}</span>
      {practice > 0 && <span className="inline-flex items-center gap-1 rounded-full bg-pen-soft px-2.5 py-1 font-semibold text-pen"><Icon d={ICONS.check} className="h-3.5 w-3.5" />{practice} question{practice > 1 ? 's' : ''}</span>}
    </div>
  </Link>;
}

/** Which paper's news to show: a segmented control (one choice at a time) that scrolls sideways on narrow phones. */
function PaperTabs({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return <div role="group" aria-label="Newspaper or magazine" className="flex overflow-x-auto rounded-2xl border border-edge bg-[rgb(var(--c-chip))] p-1 [scrollbar-width:none]">
    {PAPER_TABS.map((option) => <button key={option.key} type="button" aria-pressed={value === option.key} onClick={() => onChange(option.key)}
      className={`inline-flex min-h-[40px] flex-1 items-center justify-center whitespace-nowrap rounded-xl px-3.5 text-sm font-semibold transition duration-150 active:scale-[0.97] ${value === option.key ? 'bg-pen text-on-accent shadow-card' : 'text-ink hover:bg-surface'}`}>{option.label}</button>)}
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

/** Shown when one paper and one day are chosen: names the edition, lists the must-know items and opens its full brief. */
function EditionHeader({ paper, date, total }: { paper: string; date: string; total?: number }) {
  const edition = useEdition(paper, date);
  const data = edition.data;
  return <section aria-label={`${paperName(paper)} edition of ${dayMonthYear(date)}`} className="card overflow-hidden border-pen/40">
    <div className="bg-pen-soft p-4 md:p-5">
      <h2 className="text-xl md:text-2xl">{paperName(paper)}{data?.editionLabel ? ` · ${data.editionLabel}` : ''}</h2>
      <p className="mt-1 text-sm text-slate-600">{longDate(date)}</p>
      <div className="mt-3 flex flex-wrap gap-2 text-sm font-semibold">
        {typeof total === 'number' && <span className="rounded-full bg-surface px-3 py-1"><span className="num">{total}</span> article{total === 1 ? '' : 's'}</span>}
        {data && <span className="rounded-full bg-surface px-3 py-1"><span className="num">{data.counts.practiceQuestions}</span> practice question{data.counts.practiceQuestions === 1 ? '' : 's'}</span>}
      </div>
    </div>
    <div className="p-4 md:p-5">
      {edition.isLoading && <div className="space-y-2" role="status" aria-label="Loading the daily brief"><div className="skeleton h-4 w-4/5" /><div className="skeleton h-4 w-3/5" /></div>}
      {edition.isError && <p role="alert" className="text-sm text-bad">Could not load the daily brief.</p>}
      {data && <>
        <p className="text-sm font-semibold">Must know today</p>
        <ol className="mt-2 space-y-2.5 text-sm">{data.snapshot.slice(0, 5).map((item, index) => <li key={item.line} className="flex gap-3"><span aria-hidden="true" className="num grid h-6 w-6 flex-none place-items-center rounded-full bg-pen-soft text-xs font-bold text-pen">{index + 1}</span><span><span className="mr-1.5 inline-block rounded-full bg-mark-soft px-2 py-0.5 text-xs font-semibold">{item.paper}</span>{item.articleId ? <Link to={`/news/${item.articleId}`} className="text-ink underline decoration-line underline-offset-4 hover:text-pen hover:decoration-pen">{item.line}</Link> : item.line}</span></li>)}</ol>
        <Link to={`/news/edition/${paper}/${date}`} className="btn-primary mt-5 w-full sm:w-auto">Open the full daily brief</Link>
      </>}
      {edition.data === null && <p className="text-sm text-slate-600">This edition has articles but no daily brief yet.</p>}
    </div>
  </section>;
}
