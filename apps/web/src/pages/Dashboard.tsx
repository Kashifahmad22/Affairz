import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { translations, type Language } from '../i18n';
import { NewsBrowser } from '../components/NewsBrowser';
import { getJson } from '../lib/api';
import { formatLabels, labelFor, levelLabels, share, typeLabels } from '../lib/patternLabels';

type Profile = { questions: number; currentAffairs: number; byType: Record<string, number>; byFormat: Record<string, number> };
type Pyq = { id: string; questionEn: string; currentAffairsLevel?: number | null; currentAffairsType?: string | null; format?: string; paper: { year: number; paperName: string } };
const top = (counts: Record<string, number>, n: number) => Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, n);

export function Dashboard({ language }: { language: Language }) {
  const t = translations[language];
  const [params] = useSearchParams();
  const pattern = useQuery({ queryKey: ['pattern-profile'], queryFn: () => getJson<Profile>('/pyqs/pattern') });
  const pyqs = useQuery({ queryKey: ['dashboard-ca-pyqs'], queryFn: () => getJson<Pyq[]>('/pyqs?page=1&pageSize=3&currentAffairs=true') });
  const profile = pattern.data;
  return <div className="space-y-10">
    <section className="rounded-3xl bg-ink p-7 text-white md:p-12"><p className="mb-3 text-sm uppercase tracking-[.2em] text-slate-300">{t.greeting}, aspirant</p><h1 className="max-w-xl text-4xl leading-tight md:text-6xl">{t.subtitle}</h1><p className="mt-5 max-w-lg text-slate-300">Read the day's current affairs the way UPPCS asks it: each item shows its likely question style, with practice questions.</p><div className="mt-7 flex flex-wrap gap-3"><Link to="/news" className="inline-block rounded-full bg-saffron px-5 py-3 font-semibold">Explore current affairs →</Link><Link to="/patterns" className="inline-block rounded-full border border-slate-400 px-5 py-3">How it is asked</Link></div></section>

    <section><div className="mb-4 flex items-end justify-between"><h2 className="text-2xl">{t.today}</h2><Link to={`/news${params.toString() ? `?${params}` : ''}`} className="text-sm text-sage">View all</Link></div><NewsBrowser language={language} limit={6} /></section>

    {profile && profile.questions > 0 && <section className="rounded-2xl bg-white p-6"><div className="flex items-end justify-between"><h2 className="text-2xl">How current affairs is asked</h2><Link to="/patterns" className="text-sm text-sage">See the full pattern</Link></div><p className="mt-2 text-slate-600"><strong className="text-sage">{share(profile.currentAffairs, profile.questions)}%</strong> of past UPPCS Prelims GS-I questions were current affairs. Most often they ask about:</p><div className="mt-3 flex flex-wrap gap-2 text-sm">{top(profile.byType, 3).map(([key, count]) => <Link key={key} to={`/pyqs?currentAffairs=true&caType=${key}`} className="rounded-full bg-saffron/20 px-3 py-1">{labelFor(typeLabels, key)} · {share(count, profile.currentAffairs)}%</Link>)}</div><p className="mt-4 text-sm text-slate-500">In these styles:</p><div className="mt-2 flex flex-wrap gap-2 text-sm">{top(profile.byFormat, 3).map(([key, count]) => <Link key={key} to={`/pyqs?currentAffairs=true&format=${key}`} className="rounded-full bg-slate-100 px-3 py-1">{labelFor(formatLabels, key)} · {share(count, profile.currentAffairs)}%</Link>)}</div></section>}

    <section><div className="mb-4 flex items-end justify-between"><h2 className="text-2xl">Past questions on current affairs</h2><Link to="/pyqs?currentAffairs=true" className="text-sm text-sage">Browse all</Link></div>{pyqs.data?.length === 0 && <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-slate-500">{t.empty}</div>}<div className="space-y-3">{pyqs.data?.map((item) => <Link to={`/pyqs/${item.id}`} key={item.id} className="block rounded-2xl bg-white p-5 shadow-sm"><p className="text-sm text-sage">{item.paper.year} · {item.paper.paperName}</p><div className="mt-2 flex flex-wrap gap-2 text-xs">{item.format && item.format !== 'DESCRIPTIVE' && <span className="rounded-full bg-slate-100 px-2 py-1">{labelFor(formatLabels, item.format)}</span>}{!!item.currentAffairsLevel && <span className="rounded-full bg-saffron/20 px-2 py-1">{levelLabels[String(item.currentAffairsLevel)]}</span>}{!!item.currentAffairsLevel && item.currentAffairsType && <span className="rounded-full bg-slate-100 px-2 py-1">{labelFor(typeLabels, item.currentAffairsType)}</span>}</div><p className="mt-2 line-clamp-3">{item.questionEn}</p></Link>)}</div></section>
  </div>;
}
