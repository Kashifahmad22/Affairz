import { TabList, type TabItem } from '../TabList';

export type StudyTabItem = TabItem;
export const studyTabId = (key: string) => `study-tab-${key}`;
export const STUDY_PANEL_ID = 'study-panel';

/** The Study section tabs. Inactive panels are never rendered, so only the selected tab points at the single mounted panel. */
export function StudyTabList({ tabs, selected, onSelect }: { tabs: readonly StudyTabItem[]; selected: string; onSelect: (key: string) => void }) {
  return <TabList label="Study sections" tabs={tabs} selected={selected} onSelect={onSelect} idFor={studyTabId} panelId={STUDY_PANEL_ID} controls="selected"
    className="-mx-4 flex gap-1 overflow-x-auto px-4 pb-1 md:mx-0 md:overflow-visible md:p-0"
    tabClass={(on) => `min-h-[44px] flex-none rounded-full border px-4 text-sm font-medium ${on ? 'border-pen bg-pen text-on-accent' : 'border-line bg-surface text-ink'}`} />;
}
