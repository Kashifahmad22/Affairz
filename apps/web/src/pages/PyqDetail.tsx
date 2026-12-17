import { Link, useParams } from 'react-router-dom';
import { useQuery, useMutation } from '@tanstack/react-query';
import { apiRequest, getJson } from '../lib/api';
import { AnswerKeyNote } from '../components/AnswerKeyNote';
type Pyq = { questionEn: string; questionHi?: string; explanationEn?: string; explanationHi?: string; format?: string; marks?: number | null; wordLimit?: number | null; options: { id: string; label: string; textEn: string; textHi?: string }[]; paper: { year: number; paperName: string; answerKeyKind?: string; examination: { name: string } } };
type BookmarkData = { news: unknown[]; pyqs: { pyqQuestionId: string }[] };
export function PyqDetail() {
  const { id } = useParams(); const query = useQuery({ queryKey: ['pyq', id], queryFn: () => getJson<Pyq>(`/pyqs/${id}`), enabled: Boolean(id) }); const bookmarks = useQuery({ queryKey: ['bookmarks'], queryFn: () => apiRequest<BookmarkData>('/bookmarks'), retry: false });
  const bookmark = useMutation({ mutationFn: () => apiRequest('/bookmarks', { method: 'POST', body: JSON.stringify({ type: 'pyq', id }) }), onSuccess: () => bookmarks.refetch() });
  if (query.isLoading) return <p>Loading question…</p>; if (query.isError || !query.data) return <p className="rounded-xl bg-red-50 p-4 text-red-700">Question unavailable.</p>;
  const item = query.data; const saved = bookmarks.data?.data.pyqs.some((entry) => entry.pyqQuestionId === id);
  return <article className="mx-auto max-w-3xl space-y-7"><Link to="/pyqs" className="text-sm text-sage">← Back to PYQs</Link><p className="text-sm text-sage">{item.paper.examination.name} · {item.paper.year} · {item.paper.paperName}</p><AnswerKeyNote kind={item.paper.answerKeyKind} />{item.format === 'DESCRIPTIVE' && <p className="text-sm text-slate-500">{[`Mains`, item.marks ? `${item.marks} marks` : '', item.wordLimit ? `${item.wordLimit} words` : ''].filter(Boolean).join(' · ')}</p>}<h1 className="text-3xl leading-tight">{item.questionEn}</h1><button onClick={() => bookmark.mutate()} className="rounded-full border border-sage px-4 py-2 text-sm text-sage">{saved || bookmark.isSuccess ? 'Saved' : 'Save PYQ'}</button><div className="space-y-3">{item.options.map((option) => <div className="rounded-xl bg-white p-4" key={option.id}><span className="mr-3 font-bold text-sage">{option.label}</span>{option.textEn}</div>)}</div>{item.explanationEn && <section className="rounded-2xl bg-sage/10 p-6"><h2 className="text-xl">Verified explanation</h2><p className="mt-2 text-slate-700">{item.explanationEn}</p></section>}</article>;
}
