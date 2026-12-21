import { useRef, type KeyboardEvent } from 'react';

export type StudyTabItem = readonly [key: string, label: string];
export const studyTabId = (key: string) => `study-tab-${key}`;
export const STUDY_PANEL_ID = 'study-panel';

/**
 * The Study section tabs as a WAI-ARIA tablist: roving tabindex (only the selected tab is a Tab stop),
 * Left/Right/Home/End move focus, and Enter or Space selects (manual activation, so passing over a tab
 * does not mount its panel or start its requests). Only the selected tab points at the single mounted
 * panel, because inactive panels are never rendered.
 */
export function StudyTabList({ tabs, selected, onSelect }: { tabs: readonly StudyTabItem[]; selected: string; onSelect: (key: string) => void }) {
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const current = tabs.findIndex(([key]) => key === (event.target as HTMLElement).dataset.tab);
    if (current < 0) return;
    const last = tabs.length - 1;
    const next = event.key === 'ArrowRight' ? (current === last ? 0 : current + 1) : event.key === 'ArrowLeft' ? (current === 0 ? last : current - 1) : event.key === 'Home' ? 0 : event.key === 'End' ? last : -1;
    if (next < 0) return;
    event.preventDefault(); refs.current[tabs[next][0]]?.focus();
  };
  return <div role="tablist" aria-label="Study sections" onKeyDown={onKeyDown} className="-mx-4 flex gap-1 overflow-x-auto px-4 pb-1 md:mx-0 md:overflow-visible md:p-0">
    {tabs.map(([key, label]) => <button key={key} ref={(node) => { refs.current[key] = node; }} type="button" role="tab" id={studyTabId(key)} data-tab={key} aria-selected={selected === key} aria-controls={selected === key ? STUDY_PANEL_ID : undefined} tabIndex={selected === key ? 0 : -1} onClick={() => onSelect(key)} className={`min-h-[44px] flex-none rounded-full border px-4 text-sm font-medium ${selected === key ? 'border-pen bg-pen text-on-accent' : 'border-line bg-surface text-ink'}`}>{label}</button>)}
  </div>;
}
