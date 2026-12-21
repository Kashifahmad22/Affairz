import { useRef, type KeyboardEvent } from 'react';

export type TabItem = readonly [key: string, label: string];

/**
 * A WAI-ARIA tablist with manual activation: roving tabindex (only the selected tab is a Tab stop),
 * Left/Right/Home/End move focus with wrapping, and Enter or Space selects, so passing over a tab changes
 * nothing. `controls` says which tabs point at the panel: "selected" when inactive panels are not rendered,
 * "all" when one panel is always present and its content changes with the selection.
 */
export function TabList({ label, tabs, selected, onSelect, idFor, panelId, controls, className, tabClass }: {
  label: string; tabs: readonly TabItem[]; selected: string; onSelect: (key: string) => void;
  idFor: (key: string) => string; panelId: string; controls: 'selected' | 'all'; className: string; tabClass: (selected: boolean) => string;
}) {
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const current = tabs.findIndex(([key]) => key === (event.target as HTMLElement).dataset.tab);
    if (current < 0) return;
    const last = tabs.length - 1;
    const next = event.key === 'ArrowRight' ? (current === last ? 0 : current + 1) : event.key === 'ArrowLeft' ? (current === 0 ? last : current - 1) : event.key === 'Home' ? 0 : event.key === 'End' ? last : -1;
    if (next < 0) return;
    event.preventDefault(); refs.current[tabs[next][0]]?.focus();
  };
  return <div role="tablist" aria-label={label} onKeyDown={onKeyDown} className={className}>
    {tabs.map(([key, text]) => <button key={key} ref={(node) => { refs.current[key] = node; }} type="button" role="tab" id={idFor(key)} data-tab={key} aria-selected={selected === key} aria-controls={controls === 'all' || selected === key ? panelId : undefined} tabIndex={selected === key ? 0 : -1} onClick={() => onSelect(key)} className={tabClass(selected === key)}>{text}</button>)}
  </div>;
}
