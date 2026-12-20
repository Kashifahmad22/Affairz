import { Link } from 'react-router-dom';
import { translations, type Language } from '../../i18n';
import { Flame } from '../Flame';
import { useProgress } from '../../lib/progress';
import { useMe, useSignedIn } from '../../lib/session';

/** The dark welcome block: greeting, what the app is for, the streak, and the two first steps. */
export function Hero({ language }: { language: Language }) {
  const t = translations[language];
  const signedIn = useSignedIn();
  const me = useMe();
  const progress = useProgress().data;
  const hour = new Date().getHours();
  const hello = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const firstName = me.data?.name?.trim().split(/\s+/)[0];
  const answeredToday = progress?.days.find((d) => d.date === progress.today)?.answered ?? 0;
  return <section className="relative overflow-hidden rounded-card bg-hero p-6 text-white md:p-10">
      <div aria-hidden="true" className="pointer-events-none absolute -right-6 top-6 hidden select-none gap-4 sm:flex md:right-12 md:top-10 md:gap-6">
        {['A', 'B', 'C', 'D'].map((letter) => <span key={letter} className={`grid h-14 w-14 place-items-center rounded-full border-2 font-display text-lg font-bold md:h-20 md:w-20 md:text-2xl ${letter === 'C' ? 'border-mark bg-mark text-on-mark' : 'border-white/30 text-white/50'}`}>{letter}</span>)}
      </div>
      <p className="mb-3 text-sm text-white/75">{hello}{firstName ? `, ${firstName}` : ''}</p>
      <h1 className="max-w-xl text-[2rem] leading-[1.1] md:text-5xl">{t.subtitle}</h1>
      <p className="mt-4 max-w-lg text-base text-white/75 md:mt-5 md:text-lg">Read the day's current affairs the way UPPCS asks it: each item shows its likely question style, with practice questions.</p>
      {signedIn && progress && <p className="mt-5 inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-sm text-white"><Flame lit={progress.streak.studiedToday} size={18} />{progress.streak.current}-day streak · {answeredToday} answered today</p>}
      <div className="mt-6 flex flex-col gap-3 sm:flex-row md:mt-8"><Link to="/news" className="btn bg-mark text-on-mark hover:bg-white">Explore current affairs</Link><Link to="/patterns" className="btn border border-white/30 text-white hover:border-white">How it is asked</Link></div>
    </section>
}
