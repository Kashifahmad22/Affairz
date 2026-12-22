import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { cx } from '../ui/cx';
import { inertOutside } from './inertOutside';

export type AdminSection = { key: string; label: string };

export type AdminShellProps = {
  sections: readonly AdminSection[];
  active: string;
  onSelect: (key: string) => void;
  /** The page heading (h1). */
  title: string;
  /** First breadcrumb segment, before the active section. */
  area?: string;
  /** A status line under the heading, such as "Subject saved." */
  notice?: ReactNode;
  /** Prefix for element ids, so `${idPrefix}-tab-${key}` labels `${idPrefix}-panel-${key}`. */
  idPrefix?: string;
  /** The active section's screen. */
  children: ReactNode;
};

const DESKTOP = '(min-width: 1024px)';

/**
 * Navigation and layout for the admin area: a section list beside the content from laptop width up, and the same list as a drawer below it.
 * It is a WAI-ARIA vertical tablist with one tabpanel, so every desk stays mounted exactly as before and no URL changes.
 * Arrow Up/Down, Home and End move between sections. The drawer traps focus, closes on Esc, on the scrim or on choosing a section,
 * and returns focus to the button that opened it.
 */
export function AdminShell({ sections, active, onSelect, title, area = 'Admin', notice, idPrefix = 'admin', children }: AdminShellProps) {
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const scrim = useRef<HTMLButtonElement>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const returnFocus = useRef(false);
  const current = sections.find((s) => s.key === active) ?? sections[0];

  // The drawer is a phone and tablet pattern: if the window grows to laptop width, the list is simply the sidebar.
  useEffect(() => {
    const query = typeof window.matchMedia === 'function' ? window.matchMedia(DESKTOP) : null;
    if (!query) return;
    const onChange = () => { if (query.matches) setOpen(false); };
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  // Focus goes back to the opener only after the page behind is live again (the open-drawer effect below restores it in its cleanup), or the browser refuses it.
  useEffect(() => {
    if (!open && returnFocus.current) { returnFocus.current = false; toggle.current?.focus(); }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    // Everything outside the drawer and its scrim: skip link, top bar, the rest of <main>, bottom tabs. Inert plus aria-hidden, restored on close.
    const restore = inertOutside([list.current, scrim.current].filter((el): el is HTMLDivElement | HTMLButtonElement => el !== null));
    tabRefs.current[current?.key ?? '']?.focus();
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') { event.stopPropagation(); closeDrawer(); return; }
      if (event.key !== 'Tab' || !list.current) return;
      const items = Array.from(list.current.querySelectorAll<HTMLElement>('button')).filter((b) => b.tabIndex >= 0 || b === document.activeElement);
      const close = list.current.querySelector<HTMLElement>('[data-drawer-close]');
      const ring = [...(close ? [close] : []), ...items.filter((b) => b !== close)];
      const [head, tail] = [ring[0]!, ring[ring.length - 1]!];
      if (event.shiftKey && document.activeElement === head) { event.preventDefault(); tail.focus(); }
      else if (!event.shiftKey && document.activeElement === tail) { event.preventDefault(); head.focus(); }
    };
    document.addEventListener('keydown', onKeyDown, true);
    return () => { document.removeEventListener('keydown', onKeyDown, true); document.body.style.overflow = overflow; restore(); };
  }, [open, current?.key]);

  const closeDrawer = () => { returnFocus.current = true; setOpen(false); };
  const choose = (key: string) => { onSelect(key); if (open) closeDrawer(); };
  const onKeyDown = (event: KeyboardEvent) => {
    // Move from the tab that has focus: the selection (`active`) may arrive a moment later when it lives in the URL, and two quick presses must not both start from the old one.
    const focused = sections.findIndex((s) => tabRefs.current[s.key] === document.activeElement);
    const index = focused >= 0 ? focused : sections.findIndex((s) => s.key === active);
    const next = event.key === 'ArrowDown' ? (index + 1) % sections.length : event.key === 'ArrowUp' ? (index - 1 + sections.length) % sections.length : event.key === 'Home' ? 0 : event.key === 'End' ? sections.length - 1 : -1;
    if (next < 0) return;
    event.preventDefault();
    const key = sections[next]!.key;
    onSelect(key);
    tabRefs.current[key]?.focus();
  };

  return <div className="lg:grid lg:grid-cols-[14.5rem_minmax(0,1fr)] lg:items-start lg:gap-8">
    {open && <button ref={scrim} type="button" tabIndex={-1} aria-hidden="true" onClick={closeDrawer} className="fixed inset-0 z-40 bg-overlay/60 lg:hidden" />}
    <div ref={list} id={`${idPrefix}-sections`} data-open={open} className={cx(
      'fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] overflow-y-auto border-r border-line bg-surface p-4 shadow-lift duration-200 motion-reduce:transition-none',
      'lg:sticky lg:top-24 lg:z-auto lg:max-h-[calc(100dvh-7rem)] lg:w-auto lg:max-w-none lg:translate-x-0 lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none lg:visible',
      // Opening shows it at once (a hidden element cannot take focus); closing keeps it visible until the slide-out ends.
      open ? 'visible translate-x-0 transition-transform' : 'invisible -translate-x-full transition-[transform,visibility]')}>
      <div className="mb-3 flex items-center justify-between lg:hidden">
        <p className="text-base font-bold text-ink">{area} sections</p>
        <button type="button" data-drawer-close onClick={closeDrawer} className="grid h-11 w-11 place-items-center rounded-full text-ink hover:bg-chip" aria-label="Close sections">
          <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      </div>
      <div role="tablist" aria-label={`${area} sections`} aria-orientation="vertical" onKeyDown={onKeyDown} className="flex flex-col gap-1">
        {sections.map((section) => {
          const selected = section.key === active;
          return <button key={section.key} type="button" role="tab" id={`${idPrefix}-tab-${section.key}`} aria-selected={selected} aria-controls={`${idPrefix}-panel-${section.key}`} tabIndex={selected ? 0 : -1}
            ref={(node) => { tabRefs.current[section.key] = node; }} onClick={() => choose(section.key)}
            className={cx('flex min-h-[44px] w-full items-center rounded-control border-l-[3px] px-3 text-left text-[15px] transition-colors',
              selected ? 'border-pen bg-pen-soft font-semibold text-pen' : 'border-transparent font-medium text-muted hover:bg-chip hover:text-ink')}>{section.label}</button>;
        })}
      </div>
    </div>
    <div className="min-w-0 space-y-6">
      <header className="space-y-2">
        <nav aria-label="Breadcrumb"><ol className="flex items-center gap-2 text-sm text-muted"><li>{area}</li><li aria-hidden="true">/</li><li aria-current="page" className="font-semibold text-pen">{current?.label}</li></ol></nav>
        <h1>{title}</h1>
        <button ref={toggle} type="button" onClick={() => setOpen(true)} aria-expanded={open} aria-controls={`${idPrefix}-sections`} className="inline-flex min-h-[44px] items-center gap-2 rounded-control border border-edge bg-surface px-3 text-[15px] font-semibold text-ink lg:hidden">
          <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 7h16M4 12h16M4 17h16" /></svg>Sections
        </button>
      </header>
      <div className="space-y-6">
      {notice}
      {current && <div role="tabpanel" id={`${idPrefix}-panel-${current.key}`} aria-labelledby={`${idPrefix}-tab-${current.key}`} tabIndex={0}>{children}</div>}
      </div>
    </div>
  </div>;
}
