import { useQuery } from '@tanstack/react-query';
import { getJson } from './api';

export type PaperKey = 'the-hindu' | 'the-indian-express';
/** Source filter choices of the News section. The key is what goes in the page address (`source=`) and the API query. */
export const SOURCE_OPTIONS = [
  { key: '', label: 'All sources' },
  { key: 'the-hindu', label: 'The Hindu' },
  { key: 'the-indian-express', label: 'The Indian Express' },
  { key: 'magazines', label: 'Monthly magazines' },
] as const;

export const isPaperKey = (value: string): value is PaperKey => value === 'the-hindu' || value === 'the-indian-express';
export const paperName = (key: string) => SOURCE_OPTIONS.find((option) => option.key === key)?.label ?? key;
export const isIsoDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
export const monthOfDate = (date: string) => date.slice(0, 7);

const fmt = (date: string, options: Intl.DateTimeFormatOptions) => new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', { ...options, timeZone: 'UTC' });
/** "2026-12-18" -> "Friday, 18 December 2026" (UTC so the day never drifts with the viewer's time zone). */
export const longDate = (date: string) => fmt(date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
/** "2026-12-18" -> "18 December 2026". */
export const dayMonthYear = (date: string) => fmt(date, { day: 'numeric', month: 'long', year: 'numeric' });
export const weekdayShort = (date: string) => fmt(date, { weekday: 'short' });
export const dayOfMonth = (date: string) => String(Number(date.slice(8, 10)));

const FILTER_KEYS = ['source', 'month', 'date', 'subjectId', 'caType', 'format', 'search'] as const;
export type FilterKey = (typeof FILTER_KEYS)[number];

/**
 * Next page address after one filter changes. Picking a day also selects its month; picking another month drops a day that is not in it;
 * the page number always resets. The chosen paper stays when the day or month changes, and the day stays when the paper changes.
 */
export function applyFilter(current: URLSearchParams, key: FilterKey, value: string): URLSearchParams {
  const next = new URLSearchParams(current);
  next.delete('page');
  if (value) next.set(key, value); else next.delete(key);
  if (key === 'date' && value) next.set('month', monthOfDate(value));
  if (key === 'month') { const date = next.get('date'); if (date && monthOfDate(date) !== value) next.delete('date'); }
  return next;
}

/** Query string for GET /news from the page address. Unknown or malformed values are dropped. */
export function newsQuery(params: URLSearchParams, page: number, pageSize: number): URLSearchParams {
  const query = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
  for (const key of FILTER_KEYS) {
    const value = params.get(key) ?? '';
    if (!value) continue;
    if (key === 'date' && !isIsoDate(value)) continue;
    if (key === 'month' && !/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) continue;
    query.set(key, value);
  }
  return query;
}

export type DayInfo = { date: string; articles: number; questions: number };
export const useDays = (month: string, source: string) => useQuery({ queryKey: ['news-days', month, source], queryFn: () => getJson<DayInfo[]>(`/news/days?month=${month}${source ? `&source=${source}` : ''}`), enabled: /^\d{4}-\d{2}$/.test(month), staleTime: 300000 });

export type EditionSnapshotItem = { line: string; paper: string; headline?: string; articleId: string | null };
export type EditionView = {
  id: string; paper: PaperKey; paperName: string; date: string; editionLabel: string | null; counts: { articles: number; practiceQuestions: number };
  snapshot: EditionSnapshotItem[];
  staticLinks: { topic: string; headline?: string; articleId: string | null; staticConcepts: string[]; pyqAngle: string }[];
  examTraps: { trap: string; correct: string }[];
  mains: { index: number; marks: number; words: number; paper: string; questionEn: string }[];
  fillBlanks: { index: number; statement: string }[];
  matchPairs: { left: string[]; right: string[] };
};
/** One paper's brief for one day; resolves to null (not an error) when that day has no brief. */
export const useEdition = (paper: string, date: string) => useQuery({
  queryKey: ['edition', paper, date], enabled: isPaperKey(paper) && isIsoDate(date), staleTime: 300000, retry: false,
  queryFn: async () => { try { return await getJson<EditionView>(`/news/editions/${paper}/${date}`); } catch (error) { if ((error as { status?: number }).status === 404) return null; throw error; } },
});

export type EditionListItem = { paper: PaperKey; paperName: string; date: string; editionLabel: string | null };
export const useLatestEditions = (limit = 6) => useQuery({ queryKey: ['editions-latest', limit], queryFn: () => getJson<EditionListItem[]>(`/news/editions?limit=${limit}`), staleTime: 300000 });
