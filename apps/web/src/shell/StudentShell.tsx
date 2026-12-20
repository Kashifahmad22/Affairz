import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { cx } from '../ui/cx';

export type ShellDestination = {
  to: string;
  /** Full name, used in the top menu. */
  label: string;
  /** Shorter text under the icon in the bottom tabs. Defaults to `label`. The tab is named by this visible text (WCAG 2.5.3 label in name). */
  short?: string;
  icon?: ReactNode;
  /** Match only this exact path (Home). */
  end?: boolean;
};

export type StudentShellProps = {
  /** The five main destinations: the top menu from tablet width up, the bottom tabs on phones. */
  destinations: readonly ShellDestination[];
  /** Destinations that appear only in the top menu (Patterns). */
  moreDestinations?: readonly ShellDestination[];
  /** Right end of the top bar: streak, profile or sign-in. */
  actions?: ReactNode;
  /** Changes when the screen or list page changes, so the new screen starts at the top. */
  scrollKey?: string;
  /** Wider content column for dense screens such as the admin desks. */
  width?: 'page' | 'wide';
  children: ReactNode;
};

const topLink = ({ isActive }: { isActive: boolean }) => cx(
  'relative px-3 py-2 text-[15px] font-medium transition-colors after:absolute after:inset-x-3 after:-bottom-[13px] after:h-[3px] after:rounded-full',
  isActive ? 'text-pen after:bg-pen' : 'text-slate-600 after:bg-transparent hover:text-ink');
const tabLink = ({ isActive }: { isActive: boolean }) => cx('flex min-h-[56px] flex-1 flex-col items-center justify-center gap-0.5 text-xs font-medium leading-tight', isActive ? 'text-pen' : 'text-slate-500');

/**
 * The student frame: skip link, sticky top bar (brand, top menu from tablet width up, actions), the content column and the phone bottom tabs.
 * It knows nothing about data. Layout supplies destinations and actions, so the same frame can carry other destination sets later.
 */
export function StudentShell({ destinations, moreDestinations = [], actions, scrollKey, width = 'page', children }: StudentShellProps) {
  const { pathname } = useLocation();
  const [scrolled, setScrolled] = useState(false);
  // A new screen (or the next page of a list) starts at the top, like an app.
  useEffect(() => { window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior }); }, [pathname, scrollKey]);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  const column = width === 'wide' ? 'max-w-[88rem]' : 'max-w-6xl';
  return <div className="min-h-[100dvh]">
    <a href="#content" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-4 focus:py-2">Skip to content</a>
    <header className={cx('sticky top-0 z-30 border-b bg-surface/85 backdrop-blur-md backdrop-saturate-150 transition-shadow duration-200', scrolled ? 'border-line shadow-lift' : 'border-transparent')}>
      <div className={cx('mx-auto flex h-14 items-center gap-3 px-4 md:h-16 md:px-6 lg:gap-6', column)}>
        <Link to="/" className="font-display text-2xl font-bold tracking-tight text-ink">affairz<span className="text-pen">.</span></Link>
        <nav aria-label="Main" className="ml-1 hidden items-center gap-1 md:flex lg:ml-4">
          {[...destinations, ...moreDestinations].map((item) => <NavLink key={item.to} to={item.to} end={item.end} className={topLink}>{item.label}</NavLink>)}
        </nav>
        <div className="ml-auto flex items-center gap-2">{actions}</div>
      </div>
    </header>
    <main id="content" key={pathname} className={cx('animate-page mx-auto px-4 py-6 pb-28 md:px-6 md:py-10 md:pb-16', column)}>{children}</main>
    <nav aria-label="Main" className="pad-safe-b fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/90 backdrop-blur-md md:hidden">
      <div className="mx-auto flex max-w-xl">
        {destinations.map((item) => <NavLink key={item.to} to={item.to} end={item.end} className={tabLink}>
          {({ isActive }) => <><span className={cx('grid h-7 w-12 place-items-center rounded-full transition-colors', isActive && 'bg-pen-soft')}>{item.icon}</span><span>{item.short ?? item.label}</span></>}
        </NavLink>)}
      </div>
    </nav>
  </div>;
}
