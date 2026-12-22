import { dayMonthYear } from '../../lib/editions';
import { SaveToggle } from '../SaveToggle';
import type { Detail, Language } from './types';

type Props = { item: Detail; language: Language; saved: boolean; pending: boolean; failed: boolean; onSave: () => void };

/** Headline, summary and the save button. */
export function ArticleHeader({ item, language, saved, pending, failed, onSave }: Props) {
  return <header><p className="text-sm font-semibold text-pen">Verified editorial brief{item.publishedAt ? ` · ${item.sourceName} · ${dayMonthYear(item.publishedAt.slice(0, 10))}` : ''}</p><h1 className="mt-3 text-4xl leading-tight md:text-5xl">{language === 'hi' && item.headlineHi ? item.headlineHi : item.headlineEn}</h1><p className="mt-5 text-xl text-muted">{language === 'hi' && item.summaryHi ? item.summaryHi : item.summaryEn}</p><div className="mt-4"><SaveToggle saved={saved} pending={pending} failed={failed} onToggle={onSave} unsavedLabel="Save article" className="rounded-full border border-pen px-4 py-2 text-sm text-pen" /></div></header>;
}
