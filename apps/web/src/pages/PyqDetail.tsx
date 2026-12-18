import { QuestionBody } from '../components/QuestionBody';
import { SkeletonList } from '../components/Skeleton';
import { Link, useParams } from 'react-router-dom';
import { useQuery, useMutation } from '@tanstack/react-query';
import { apiRequest, getJson } from '../lib/api';
import { AnswerKeyNote } from '../components/AnswerKeyNote';
import { PyqAnswer } from '../components/PyqAnswer';
import { BackButton } from '../components/BackButton';
import { formatQuestion } from '../lib/questionText';
type Pyq = { questionEn: string; questionHi?: string; explanationEn?: string; explanationHi?: string; format?: string; marks?: number | null; wordLimit?: number | null; options: { id: string; label: string; textEn: string; textHi?: string }[]; paper: { year: number; paperName: string; answerKeyKind?: string; examination: { name: string } } };
type BookmarkData = { news: unknown[]; pyqs: { pyqQuestionId: string }[] };
export function PyqDetail() {
  const { id } = useParams(); const query = useQuery({ queryKey: ['pyq', id], queryFn: () => getJson<Pyq>(`/pyqs/${id}`), enabled: Boolean(id) }); const bookmarks = useQuery({ queryKey: ['bookmarks'], queryFn: () => apiRequest<BookmarkData>('/bookmarks'), retry: false });
  const bookmark = useMutation({ mutationFn: () => apiRequest('/bookmarks', { method: 'POST', body: JSON.stringify({ type: 'pyq', id }) }), onSuccess: () => bookmarks.refetch() });
  if (query.isLoading) return <SkeletonList rows={2} label="Loading question" />; if (query.isError || !query.data) return <p className="rounded-xl bg-red-50 p-4 text-red-700">Question unavailable.</p>;
  const item = query.data; const saved = bookmarks.data?.data.pyqs.some((entry) => entry.pyqQuestionId === id);
  return <article className="mx-auto max-w-3xl space-y-7"><BackButton to="/pyqs" where="PYQs" /><p className="text-sm text-pen">{item.paper.examination.name} · {item.paper.year} · {item.paper.paperName}</p><AnswerKeyNote kind={item.paper.answerKeyKind} />{item.format === 'DESCRIPTIVE' && <p className="text-sm text-slate-500">{[`Mains`, item.marks ? `${item.marks} marks` : '', item.wordLimit ? `${item.wordLimit} words` : ''].filter(Boolean).join(' · ')}</p>}{item.options.length > 0 && item.format !== 'DESCRIPTIVE' && id ? <PyqAnswer key={id} mode="PYQ" question={{ id, questionEn: item.questionEn, options: item.options, paper: item.paper }}><Link to={`/pyqs/solve?exclude=${id}`} className="btn-primary w-full sm:w-auto">Solve the next question</Link></PyqAnswer> : <><QuestionBody text={item.questionEn} heading="h1" />{item.explanationEn && <section className="rounded-card bg-pen-soft p-6"><h2 className="text-xl">Explanation</h2><p className="mt-2 whitespace-pre-line text-slate-700">{formatQuestion(item.explanationEn)}</p></section>}</>}<button onClick={() => bookmark.mutate()} className="btn-ghost">{saved || bookmark.isSuccess ? 'Saved' : 'Save PYQ'}</button></article>;
}
