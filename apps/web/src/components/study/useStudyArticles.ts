import { useQuery } from '@tanstack/react-query';
import { getJson } from '../../lib/api';
import type { StudyArticle } from '../../lib/study';

export const filterQuery = (subjectId: string, month: string) => [subjectId && `subjectId=${subjectId}`, month && `month=${month}`].filter(Boolean).join('&');

export function useArticles(subjectId: string, month: string) {
  return useQuery({ queryKey: ['study', subjectId, month], queryFn: () => getJson<StudyArticle[]>(`/news/study?limit=100&${filterQuery(subjectId, month)}`) });
}
