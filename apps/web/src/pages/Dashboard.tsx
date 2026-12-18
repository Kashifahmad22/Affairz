import { formatQuestion } from '../lib/questionText';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { translations, type Language } from '../i18n';
import { Flame } from '../components/Flame';
import { NewsBrowser } from '../components/NewsBrowser';
import { getJson } from '../lib/api';
import { LatestEditions } from '../components/LatestEditions';
import { useProgress } from '../lib/progress';
import { useMe, useSignedIn } from '../lib/session';
import { Localized, useLanguage } from '../lib/useLanguage';
import { formatLabels, labelFor, levelLabels, share, typeLabels } from '../lib/patternLabels';

type Profile = { questions: number; currentAffairs: number; byType: Record<string, number>; byFormat: Record<string, number> };
type Pyq = { id: string; questionEn: string; questionHi?: string | null; currentAffairsLevel?: number | null; currentAffairsType?: string | null; format?: string; paper: { year: number; paperName: string } };
const top = (counts: Record<string, number>, n: number) => Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, n);

export function Dashboard({ language: languageProp }: { language?: Language }) {
  const context = useLanguage(); const language = languageProp ?? context.language;
  const t = translations[language];
  const [params] = useSearchParams();
  const pattern = useQuery({ queryKey: ['pattern-profile'], queryFn: () => getJson<Profile>('/pyqs/pattern') });
  const pyqs = useQuery({ queryKey: ['dashboard-ca-pyqs'], queryFn: () => getJson<Pyq[]>('/pyqs?page=1&pageSize=3&currentAffairs=true') });
  const profile = pattern.data;
  const signedIn = useSignedIn();
  const me = useMe();
  const progress = useProgress().data;
  const hour = new Date().getHours();
  const hello = language === 'hi' ? (hour < 12 ? 'सुप्रभात' : hour < 17 ? 'नमस्कार' : 'शुभ संध्या') : hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const firstName = me.data?.name?.trim().split(/\s+/)[0];
  const answeredToday = progress?.days.find((d) => d.date === progress.today)?.answered ?? 0;
  return <div className="space-y-8 md:space-y-10">
    <section className="relative overflow-hidden rounded-card bg-hero p-6 text-white md:p-10">
      <div aria-hidden="true" className="pointer-events-none absolute -right-6 top-6 hidden select-none gap-4 sm:flex md:right-12 md:top-10 md:gap-6">
        {['A', 'B', 'C', 'D'].map((letter) => <span key={letter} className={`grid h-14 w-14 place-items-center rounded-full border-2 font-display text-lg font-bold md:h-20 md:w-20 md:text-2xl ${letter === 'C' ? 'border-mark bg-mark text-[#0f1530]' : 'border-white/30 text-white/50'}`}>{letter}</span>)}
      </div>
      <p className="mb-3 text-sm text-white/75">{hello}{firstName ? `, ${firstName}` : ''}</p>
      <h1 className="max-w-xl text-[2rem] leading-[1.1] md:text-5xl">{t.subtitle}</h1>
      <p className="mt-4 max-w-lg text-base text-white/75 md:mt-5 md:text-lg">Read the day's current affairs the way UPPCS asks it: each item shows its likely question style, with practice questions.</p>
      {signedIn && progress && <p className="mt-5 inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-sm text-white"><Flame lit={progress.streak.studiedToday} size={18} />{progress.streak.current}-day streak · {answeredToday} answered today</p>}
      <div className="mt-6 flex flex-col gap-3 sm:flex-row md:mt-8"><Link to="/news" className="btn bg-mark text-[#0f1530] hover:bg-white">Explore current affairs</Link><Link to="/patterns" className="btn border border-white/30 text-white hover:border-white">How it is asked</Link></div>
    </section>
    <section aria-label="Ways to study" className="grid gap-3 md:grid-cols-5">
      <Link to="/practice" className="card-link flex flex-col justify-between border-pen/40 bg-pen/5 p-6 md:col-span-3 md:p-8"><div><h2 className="text-2xl">Practice</h2><p className="mt-2 text-slate-600">Past questions and magazine-based questions, one answer at a time. The right option shows as soon as you choose.</p></div><span className="mt-8 font-semibold text-pen underline decoration-2 underline-offset-4">Set up a practice session</span></Link>
      <div className="grid gap-3 md:col-span-2">
        {[['/study', 'Study', 'Flashcards, quizzes and notes from the latest news'], ['/patterns', 'Patterns', 'How past papers asked current affairs']].map(([to, title, text]) => <Link key={to} to={to} className="card-link flex flex-col justify-center p-5"><h2 className="text-lg">{title}</h2><p className="mt-1 text-sm text-slate-600">{text}</p></Link>)}
      </div>
    </section>

    <LatestEditions />

    <section><div className="mb-4 flex items-end justify-between gap-3"><h2>{t.today}</h2><Link to={`/news${params.toString() ? `?${params}` : ''}`} className="text-sm text-pen">{t.viewAll}</Link></div><NewsBrowser language={language} limit={6} compact /></section>

    {profile && profile.questions > 0 && <section className="card p-6"><div className="flex items-end justify-between"><h2 className="text-2xl">How current affairs is asked</h2><Link to="/patterns" className="text-sm text-pen">See the full pattern</Link></div><p className="mt-2 text-slate-600"><strong className="text-pen">{share(profile.currentAffairs, profile.questions)}%</strong> of past UPPCS Prelims GS-I questions were current affairs. Most often they ask about:</p><div className="mt-3 flex flex-wrap gap-2 text-sm">{top(profile.byType, 3).map(([key, count]) => <Link key={key} to={`/pyqs?currentAffairs=true&caType=${key}`} className="rounded-full bg-mark-soft px-3 py-1">{labelFor(typeLabels, key)} · {share(count, profile.currentAffairs)}%</Link>)}</div><p className="mt-4 text-sm text-slate-500">In these styles:</p><div className="mt-2 flex flex-wrap gap-2 text-sm">{top(profile.byFormat, 3).map(([key, count]) => <Link key={key} to={`/pyqs?currentAffairs=true&format=${key}`} className="rounded-full bg-slate-100 px-3 py-1">{labelFor(formatLabels, key)} · {share(count, profile.currentAffairs)}%</Link>)}</div></section>}

    <section><div className="mb-4 flex items-end justify-between"><h2 className="text-2xl">{t.pastQuestionsCa}</h2><Link to="/pyqs?currentAffairs=true" className="text-sm text-pen">{t.browseAll}</Link></div>{pyqs.data?.length === 0 && <div className="rounded-2xl border border-dashed border-slate-300 bg-surface p-8 text-center text-slate-500">{t.empty}</div>}<div className="space-y-3">{pyqs.data?.map((item) => <Link to={`/pyqs/${item.id}`} key={item.id} className="block card p-5 transition-colors hover:border-pen"><p className="text-sm text-pen">{item.paper.year} · {item.paper.paperName}</p><div className="mt-2 flex flex-wrap gap-2 text-xs">{item.format && item.format !== 'DESCRIPTIVE' && <span className="rounded-full bg-slate-100 px-2 py-1">{labelFor(formatLabels, item.format)}</span>}{!!item.currentAffairsLevel && <span className="rounded-full bg-mark-soft px-2 py-1">{levelLabels[String(item.currentAffairsLevel)]}</span>}{!!item.currentAffairsLevel && item.currentAffairsType && <span className="rounded-full bg-slate-100 px-2 py-1">{labelFor(typeLabels, item.currentAffairsType)}</span>}</div><Localized as="p" className="mt-2 line-clamp-3 whitespace-pre-line" en={formatQuestion(item.questionEn)} hi={item.questionHi ? formatQuestion(item.questionHi) : null} /></Link>)}</div></section>
  </div>;
}
