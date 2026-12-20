import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { cx } from './cx';

export type TabItem = { id: string; label: ReactNode; panel: ReactNode };
export type TabsProps = { tabs: TabItem[]; label: string; value?: string; defaultValue?: string; onValueChange?: (id: string) => void; className?: string };

/**
 * WAI-ARIA tabs with automatic activation. Left/Right (and Home/End) move focus and select; only the selected tab is in the Tab order,
 * so Tab moves into the panel. Works controlled (value + onValueChange) or uncontrolled (defaultValue).
 * `label` names the tab list for screen readers (for example "Article sections").
 */
export function Tabs({ tabs, label, value, defaultValue, onValueChange, className }: TabsProps) {
  const base = useId();
  const [inner, setInner] = useState(defaultValue ?? tabs[0]?.id);
  const selected = value ?? inner;
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  const select = (id: string) => { if (value === undefined) setInner(id); onValueChange?.(id); };
  const onKeyDown = (event: KeyboardEvent) => {
    const index = tabs.findIndex((t) => t.id === selected);
    const next = event.key === 'ArrowRight' ? (index + 1) % tabs.length : event.key === 'ArrowLeft' ? (index - 1 + tabs.length) % tabs.length : event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : -1;
    if (next < 0) return;
    event.preventDefault();
    const id = tabs[next]!.id;
    select(id);
    refs.current[id]?.focus();
  };
  return <div className={className}>
    <div role="tablist" aria-label={label} onKeyDown={onKeyDown} className="flex gap-1 overflow-x-auto border-b border-line">
      {tabs.map((tab) => {
        const active = tab.id === selected;
        return <button key={tab.id} ref={(el) => { refs.current[tab.id] = el; }} type="button" role="tab" id={`${base}-tab-${tab.id}`} aria-selected={active} aria-controls={`${base}-panel-${tab.id}`} tabIndex={active ? 0 : -1}
          onClick={() => select(tab.id)}
          className={cx('relative min-h-11 flex-none whitespace-nowrap px-4 text-[15px] font-semibold transition-colors after:absolute after:inset-x-3 after:bottom-0 after:h-[3px] after:rounded-full', active ? 'text-pen after:bg-pen' : 'text-muted after:bg-transparent hover:text-ink')}>{tab.label}</button>;
      })}
    </div>
    {tabs.map((tab) => <div key={tab.id} role="tabpanel" id={`${base}-panel-${tab.id}`} aria-labelledby={`${base}-tab-${tab.id}`} hidden={tab.id !== selected} tabIndex={0} className="pt-5">{tab.panel}</div>)}
  </div>;
}
