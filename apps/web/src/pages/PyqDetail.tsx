import { QuestionBody } from '../components/QuestionBody';
import { SkeletonList } from '../components/Skeleton';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { getJson } from '../lib/api';
import { useBookmarks } from '../lib/useBookmarks';
import { SaveToggle } from '../components/SaveToggle';
import { AnswerKeyNote } from '../components/AnswerKeyNote';
import { PyqAnswer } from '../components/PyqAnswer';
import { BackButton } from '../components/BackButton';
import { formatQuestion } from '../lib/questionText';
type Pyq = { questionEn: string; questionHi?: string; explanationEn?: string; explanationHi?: string; format?: string; marks?: number | null; wordLimit?: number | null; options: { id: string; label: string; textEn: string; textHi?: string }[]; paper: { year: number; paperName: string; answerKeyKind?: string; examination: { name: string } } };
export function PyqDetail() {
  const { id } = useParams(); const query = useQuery({ queryKey: ['pyq', id], queryFn: () => getJson<Pyq>(`/pyqs/${id}`), enabled: Boolean(id) }); const bookmarks = useBookmarks();
  if (query.isLoading) return <SkeletonList rows={2} label="Loading question" />; if (query.isError || !query.data) return <p className="rounded-xl bg-bad-soft p-4 text-bad">Question unavailable.</p>;
  const item = query.data; const saved = bookmarks.isSaved('pyq', id);
  return <article className="mx-auto max-w-3xl space-y-7"><BackButton to="/pyqs" where="PYQs" /><p className="text-sm text-pen">{item.paper.examination.name} · {item.paper.year} · {item.paper.paperName}</p><AnswerKeyNote kind={item.paper.answerKeyKind} />{item.format === 'DESCRIPTIVE' && <p className="text-sm text-faint">{[`Mains`, item.marks ? `${item.marks} marks` : '', item.wordLimit ? `${item.wordLimit} words` : ''].filter(Boolean).join(' · ')}</p>}{item.options.length > 0 && item.format !== 'DESCRIPTIVE' && id ? <PyqAnswer key={id} mode="PYQ" question={{ id, questionEn: item.questionEn, options: item.options, paper: item.paper }}><Link to={`/pyqs/solve?exclude=${id}`} className="btn-primary w-full sm:w-auto">Solve the next question</Link></PyqAnswer> : <><QuestionBody text={item.questionEn} heading="h1" />{item.explanationEn && <section className="rounded-card bg-pen-soft p-6"><h2 className="text-xl">Explanation</h2><p className="mt-2 whitespace-pre-line text-ink">{formatQuestion(item.explanationEn)}</p></section>}</>}<div><SaveToggle saved={saved} pending={bookmarks.pending} failed={bookmarks.save.isError || bookmarks.unsave.isError} onToggle={() => id && bookmarks.toggle('pyq', id)} unsavedLabel="Save PYQ" className="btn-ghost" /></div></article>;
}
