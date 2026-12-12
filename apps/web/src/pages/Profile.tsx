import { useMutation, useQuery } from '@tanstack/react-query';
import { apiRequest } from '../lib/api';

type BookmarkResult = { news: { currentAffair: { id: string; headlineEn: string } }[]; pyqs: { pyqQuestion: { id: string; questionEn: string } }[] };

export function Profile() {
  const authenticated = Boolean(localStorage.getItem('affairz_token'));
  const query = useQuery({ queryKey: ['bookmarks'], queryFn: () => apiRequest<BookmarkResult>('/bookmarks'), enabled: authenticated, retry: false });
  const remove = useMutation({ mutationFn: ({ type, id }: { type: string; id: string }) => apiRequest('/bookmarks/' + type + '/' + id, { method: 'DELETE' }), onSuccess: () => query.refetch() });
  if (!authenticated || query.isError) return <section className="space-y-8"><div><p className="text-sm uppercase tracking-[.2em] text-saffron">Your library</p><h1 className="mt-2 text-4xl">Saved for revision</h1></div><p className="rounded-xl bg-amber-50 p-4 text-amber-800">Sign in to view your saved items.</p></section>;
  return <section className="space-y-8"><div><p className="text-sm uppercase tracking-[.2em] text-saffron">Your library</p><h1 className="mt-2 text-4xl">Saved for revision</h1></div><section><h2 className="text-2xl">Saved articles</h2><div className="mt-3 space-y-2">{query.data?.data.news.map((item) => <div className="flex items-center justify-between rounded-xl bg-white p-4" key={item.currentAffair.id}><span>{item.currentAffair.headlineEn}</span><button onClick={() => remove.mutate({ type: 'news', id: item.currentAffair.id })} className="text-sm text-sage">Remove</button></div>)}</div></section><section><h2 className="text-2xl">Saved PYQs</h2><div className="mt-3 space-y-2">{query.data?.data.pyqs.map((item) => <div className="flex items-center justify-between rounded-xl bg-white p-4" key={item.pyqQuestion.id}><span>{item.pyqQuestion.questionEn}</span><button onClick={() => remove.mutate({ type: 'pyq', id: item.pyqQuestion.id })} className="text-sm text-sage">Remove</button></div>)}</div></section><button onClick={() => { localStorage.removeItem('affairz_token'); window.location.href = '/'; }} className="rounded-full border border-slate-300 px-5 py-3">Sign out</button></section>;
}
