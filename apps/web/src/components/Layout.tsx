import type { PropsWithChildren, ReactNode } from 'react';
import { NavLink, useLocation, useSearchParams } from 'react-router-dom';
import { translations, type Language } from '../i18n';
import { Flame } from './Flame';
import { StudentShell, type ShellDestination } from '../shell/StudentShell';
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

/** The student destinations in order. Labels come from the English strings; URLs are fixed. Exported so a test can pin them. */
export function studentDestinations(t: (typeof translations)[Language]): { main: ShellDestination[]; more: ShellDestination[] } {
  return {
    main: [
      { to: '/', label: t.home, icon: icons.home, end: true },
      { to: '/news', label: t.currentAffairs, short: t.news, icon: icons.news },
      { to: '/pyqs', label: t.pyqs, icon: icons.pyqs },
      { to: '/practice', label: t.practice, icon: icons.practice },
      { to: '/study', label: t.study, icon: icons.study },
    ],
    more: [{ to: '/patterns', label: t.patterns }],
  };
}

export function Layout({ language, children }: PropsWithChildren<{ language: Language; onLanguageChange: (l: Language) => void }>) {
  const t = translations[language];
  const progress = useProgress();
  const me = useMe();
  const signedIn = useSignedIn();
  const streak = progress.data?.streak;
  const { pathname } = useLocation();
  const [params] = useSearchParams();
  const { main, more } = studentDestinations(t);
  const actions = <>
    {signedIn && <NavLink to="/profile" aria-label={`Streak: ${streak?.current ?? 0} days`} className="flex min-h-[44px] items-center gap-1 rounded-full border border-line px-3 text-sm font-semibold"><Flame lit={Boolean(streak?.studiedToday)} />{streak?.current ?? 0}</NavLink>}
    {signedIn
      ? <NavLink to="/profile" aria-label={me.data ? `${t.profile}: ${me.data.name}` : t.profile} className={({ isActive }) => `grid h-11 w-11 place-items-center rounded-full text-sm font-bold ${isActive ? 'bg-ink text-on-ink' : 'bg-pen text-on-accent'}`}>{(me.data?.name ?? '?').trim().charAt(0).toUpperCase()}</NavLink>
      : <NavLink to="/login" className="btn-primary min-h-[44px] px-4 text-sm">Sign in</NavLink>}
  </>;
  return <StudentShell destinations={main} moreDestinations={more} actions={actions} scrollKey={params.get('page') ?? ''} width={pathname.startsWith('/admin') ? 'wide' : 'page'}>{children}</StudentShell>;
}
