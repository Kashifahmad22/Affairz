import type { PropsWithChildren, ReactNode } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { translations, type Language } from '../i18n';
import { Flame } from './Flame';
import { useProgress } from '../lib/progress';
import { useMe, useSignedIn } from '../lib/session';
import { useThemeChoice, type ThemeChoice } from '../lib/theme';

const icon = (paths: ReactNode) => <svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{paths}</svg>;
const themeIcons: Record<ThemeChoice, ReactNode> = {
  system: icon(<><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M8 20h8M12 16v4" /></>),
  light: icon(<><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>),
  dark: icon(<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5Z" />),
};
const themeName: Record<ThemeChoice, string> = { system: 'device setting', light: 'light', dark: 'dark' };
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
  const [themeChoice, cycleTheme] = useThemeChoice();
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
    <a href="#content" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-4 focus:py-2">Skip to content</a>
    <header className="sticky top-0 z-30 border-b border-line bg-surface/95 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-6 px-4 md:h-16 md:px-6">
        <Link to="/" className="font-display text-2xl font-bold tracking-tight text-ink">affairz<span className="text-pen">.</span></Link>
        <nav aria-label="Main" className="ml-4 hidden items-center gap-1 md:flex">
          {main.map((item) => <NavLink key={item.to} to={item.to} end={item.to === '/'} className={deskLink}>{item.label}</NavLink>)}
          <NavLink to="/patterns" className={deskLink}>{t.patterns}</NavLink>
        </nav>
        <div className="ml-auto flex items-center gap-2">
          {signedIn && <NavLink to="/profile" aria-label={`Streak: ${streak?.current ?? 0} days`} className="flex min-h-[44px] items-center gap-1 rounded-full border border-line px-3 text-sm font-semibold"><Flame lit={Boolean(streak?.studiedToday)} />{streak?.current ?? 0}</NavLink>}
          <button onClick={cycleTheme} className="grid h-11 w-11 place-items-center rounded-full border border-line hover:border-pen" aria-label={`Theme: ${themeName[themeChoice]}. Change theme`} title={`Theme: ${themeName[themeChoice]}`}>{themeIcons[themeChoice]}</button>
          <button onClick={() => onLanguageChange(language === 'en' ? 'hi' : 'en')} className="min-h-[44px] rounded-full border border-line px-4 text-sm font-medium hover:border-pen" aria-label={language === 'en' ? 'Switch to Hindi' : 'Switch to English'}>{language === 'en' ? 'हिंदी' : 'English'}</button>
          {signedIn ? <NavLink to="/profile" aria-label={me.data ? `${t.profile}: ${me.data.name}` : t.profile} className={({ isActive }) => `grid h-11 w-11 place-items-center rounded-full text-sm font-bold ${isActive ? 'bg-ink text-on-ink' : 'bg-pen text-on-accent'}`}>{(me.data?.name ?? '?').trim().charAt(0).toUpperCase()}</NavLink> : <NavLink to="/login" className="btn-primary min-h-[44px] px-4 text-sm">Sign in</NavLink>}
        </div>
      </div>
    </header>
    <main id="content" className="mx-auto max-w-6xl px-4 py-6 pb-28 md:px-6 md:py-10 md:pb-16">{children}</main>
    <nav aria-label="Main" className="pad-safe-b fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 backdrop-blur md:hidden">
      <div className="mx-auto flex max-w-xl">
        {main.map((item) => <NavLink key={item.to} to={item.to} end={item.to === '/'} aria-label={item.label} className={tabLink}>{({ isActive }) => <><span className={`grid h-7 w-12 place-items-center rounded-full transition-colors ${isActive ? 'bg-pen/10' : ''}`}>{item.icon}</span><span>{item.short}</span></>}</NavLink>)}
      </div>
    </nav>
  </div>;
}
