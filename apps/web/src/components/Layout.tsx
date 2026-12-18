import type { PropsWithChildren, ReactNode } from 'react';
import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useSearchParams } from 'react-router-dom';
import { translations, type Language } from '../i18n';
import { Flame } from './Flame';
import { useProgress } from '../lib/progress';
import { useMe, useSignedIn } from '../lib/session';

const icon = (paths: ReactNode) => <svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{paths}</svg>;
const icons = {
  home: icon(<><path d="M3 11l9-8 9 8" /><path d="M5 10v10h14V10" /></>),
  news: icon(<><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M8 8h8M8 12h8M8 16h5" /></>),
  pyqs: icon(<><circle cx="12" cy="12" r="9" /><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7M12 17h.01" /></>),
  practice: icon(<><circle cx="7" cy="7" r="3" /><circle cx="7" cy="17" r="3" /><path d="M14 7h6M14 17h6" /><circle cx="7" cy="7" r="1" fill="currentColor" /></>),
  study: icon(<><rect x="3" y="6" width="14" height="14" rx="2" /><path d="M7 6V4a1 1 0 0 1 1-1h11a2 2 0 0 1 2 2v11a1 1 0 0 1-1 1h-2" /></>),
};

export function Layout({ language, onLanguageChange, children }: PropsWithChildren<{ language: Language; onLanguageChange: (l: Language) => void }>) {
  const t = translations[language];
  const progress = useProgress();
  const me = useMe();
  const signedIn = useSignedIn();
  const streak = progress.data?.streak;
  const { pathname } = useLocation();
  const [params] = useSearchParams();
  const page = params.get('page');
  const [scrolled, setScrolled] = useState(false);
  // A new screen (or the next page of a list) starts at the top, like an app.
  useEffect(() => { window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior }); }, [pathname, page]);
  useEffect(() => { const onScroll = () => setScrolled(window.scrollY > 4); onScroll(); window.addEventListener('scroll', onScroll, { passive: true }); return () => window.removeEventListener('scroll', onScroll); }, []);
  /** Main destinations, shown as bottom tabs on phones and as the top menu from tablet width up. */
  const main = [
    { to: '/', label: t.home, short: t.home, icon: icons.home },
    { to: '/news', label: t.currentAffairs, short: t.news, icon: icons.news },
    { to: '/pyqs', label: t.pyqs, short: t.pyqs, icon: icons.pyqs },
    { to: '/practice', label: t.practice, short: t.practice, icon: icons.practice },
    { to: '/study', label: t.study, short: t.study, icon: icons.study },
  ];
  const deskLink = ({ isActive }: { isActive: boolean }) => `relative px-3 py-2 text-[15px] font-medium transition-colors after:absolute after:inset-x-3 after:-bottom-[13px] after:h-[3px] after:rounded-full ${isActive ? 'text-pen after:bg-pen' : 'text-slate-600 after:bg-transparent hover:text-ink'}`;
  const tabLink = ({ isActive }: { isActive: boolean }) => `flex min-h-[56px] flex-1 flex-col items-center justify-center gap-0.5 text-xs font-medium leading-tight ${isActive ? 'text-pen' : 'text-slate-500'}`;
  return <div className="min-h-[100dvh]">
    <a href="#content" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-4 focus:py-2">{t.skipToContent}</a>
    <header className={`sticky top-0 z-30 border-b bg-surface/85 backdrop-blur-md backdrop-saturate-150 transition-shadow duration-200 ${scrolled ? 'border-line shadow-lift' : 'border-transparent'}`}>
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4 md:h-16 md:px-6 lg:gap-6">
        <Link to="/" lang="en" className="font-display text-2xl font-bold tracking-tight text-ink">affairz<span className="text-pen">.</span></Link>
        <nav aria-label="Main" className="ml-1 hidden items-center gap-1 md:flex lg:ml-4">
          {main.map((item) => <NavLink key={item.to} to={item.to} end={item.to === '/'} className={deskLink}>{item.label}</NavLink>)}
          <NavLink to="/patterns" className={deskLink}>{t.patterns}</NavLink>
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <LanguageSwitch language={language} onChange={onLanguageChange} />
          {signedIn && <NavLink to="/profile" aria-label={`Streak: ${streak?.current ?? 0} days`} className="flex min-h-[44px] items-center gap-1 rounded-full border border-line px-3 text-sm font-semibold"><Flame lit={Boolean(streak?.studiedToday)} />{streak?.current ?? 0}</NavLink>}
          {signedIn ? <NavLink to="/profile" aria-label={me.data ? `${t.profile}: ${me.data.name}` : t.profile} className={({ isActive }) => `grid h-11 w-11 place-items-center rounded-full text-sm font-bold ${isActive ? 'bg-ink text-on-ink' : 'bg-pen text-on-accent'}`}>{(me.data?.name ?? '?').trim().charAt(0).toUpperCase()}</NavLink> : <NavLink to="/login" className="btn-primary min-h-[44px] px-4 text-sm">{t.signIn}</NavLink>}
        </div>
      </div>
    </header>
    <main id="content" key={pathname} className="animate-page mx-auto max-w-6xl px-4 py-6 pb-28 md:px-6 md:py-10 md:pb-16">{children}</main>
    <nav aria-label="Main" className="pad-safe-b fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/90 backdrop-blur-md md:hidden">
      <div className="mx-auto flex max-w-xl">
        {main.map((item) => <NavLink key={item.to} to={item.to} end={item.to === '/'} aria-label={item.label} className={tabLink}>{({ isActive }) => <><span className={`grid h-7 w-12 place-items-center rounded-full transition-colors ${isActive ? 'bg-pen-soft' : ''}`}>{item.icon}</span><span>{item.short}</span></>}</NavLink>)}
      </div>
    </nav>
  </div>;
}

/** Segmented English | Hindi control. Stable accessible names: group "Language / भाषा", buttons "English" and "Hindi" (aria-pressed marks the active one). */
export function LanguageSwitch({ language, onChange }: { language: Language; onChange: (language: Language) => void }) {
  const option = (value: Language, name: string, children: ReactNode) => <button type="button" aria-label={name} aria-pressed={language === value} onClick={() => onChange(value)} className={`inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-full px-2.5 text-sm font-semibold transition-colors ${language === value ? 'bg-pen text-on-accent' : 'text-ink hover:bg-raised'}`}>{children}</button>;
  return <div role="group" aria-label="Language / भाषा" className="flex items-center gap-0.5 rounded-full border border-edge bg-[rgb(var(--c-chip))] p-0.5">
    {option('en', 'English', <span lang="en">EN</span>)}
    {option('hi', 'Hindi', <span lang="hi">हिं</span>)}
  </div>;
}
