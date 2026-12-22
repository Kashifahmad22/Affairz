import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, apiRequest } from './api';

export type BookmarkType = 'news' | 'pyq';
export type BookmarkData = {
  news: { currentAffairId: string; currentAffair: { id: string; headlineEn: string } }[];
  pyqs: { pyqQuestionId: string; pyqQuestion: { id: string; questionEn: string } }[];
};

/**
 * The cache entry every saved-items screen shares. The key and the stored value (the raw `{ data: { news, pyqs } }` API result) must not change:
 * Profile reads the same entry with its own code, so a different shape written here would break it.
 */
export const BOOKMARKS_KEY = ['bookmarks'] as const;

const send = (path: string, init: RequestInit, tolerate: number) => apiRequest(path, init).catch((error: unknown) => { if (!(error instanceof ApiError) || error.status !== tolerate) throw error; });

/** Saved articles and past questions: the list, whether one item is saved, and save / unsave. A repeated save (409) or removing something already removed (404) counts as done. */
export function useBookmarks(enabled = true) {
  const client = useQueryClient();
  const query = useQuery({ queryKey: BOOKMARKS_KEY, queryFn: () => apiRequest<BookmarkData>('/bookmarks'), retry: false, enabled });
  const refresh = () => client.invalidateQueries({ queryKey: BOOKMARKS_KEY });
  const save = useMutation({ mutationFn: ({ type, id }: { type: BookmarkType; id: string }) => send('/bookmarks', { method: 'POST', body: JSON.stringify({ type, id }) }, 409), onSuccess: refresh });
  const unsave = useMutation({ mutationFn: ({ type, id }: { type: BookmarkType; id: string }) => send(`/bookmarks/${type}/${id}`, { method: 'DELETE' }, 404), onSuccess: refresh });
  const news = query.data?.data.news ?? []; const pyqs = query.data?.data.pyqs ?? [];
  const isSaved = (type: BookmarkType, id: string | undefined) => !!id && (type === 'news' ? news.some((entry) => entry.currentAffairId === id) : pyqs.some((entry) => entry.pyqQuestionId === id));
  return { query, news, pyqs, isSaved, save, unsave, toggle: (type: BookmarkType, id: string) => (isSaved(type, id) ? unsave : save).mutate({ type, id }), pending: save.isPending || unsave.isPending };
}
