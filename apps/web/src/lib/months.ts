import { useQuery } from '@tanstack/react-query';
import { getJson } from './api';

export type MonthInfo = { month: string; articles: number; questions: number };

/** "2026-01" -> "January 2026". */
export const monthLabel = (value: string) => new Date(`${value}-01T00:00:00Z`).toLocaleString('en', { month: 'long', year: 'numeric', timeZone: 'UTC' });

/** Months that have published current affairs, newest first. Only these are offered in month filters, so a student never picks an empty month. */
export function useMonths() {
  return useQuery({ queryKey: ['news-months'], queryFn: () => getJson<MonthInfo[]>('/news/months'), staleTime: 300000 });
}
