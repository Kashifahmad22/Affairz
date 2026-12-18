import { QuestionBody } from '../components/QuestionBody';
import { SkeletonList } from '../components/Skeleton';
import { Link, useParams } from 'react-router-dom';
import { useQuery, useMutation } from '@tanstack/react-query';
import { apiRequest, getJson } from '../lib/api';
import { AnswerKeyNote } from '../components/AnswerKeyNote';
import { PyqAnswer } from '../components/PyqAnswer';
import { BackButton } from '../components/BackButton';
import { formatQuestion } from '../lib/questionText';
import { EnglishTag, useLanguage } from '../lib/useLanguage';
import { pick } from '../lib/language';
import { translations } from '../i18n';
type Pyq = { questionEn: string; questionHi?: string | null; explanationEn?: string | null; explanationHi?: string | null; format?: string; marks?: number | null; wordLimit?: number | null; options: { id: string; label: string; textEn: string; textHi?: string | null }[]; paper: { year: number; paperName: string; answerKeyKind?: string; examination: { name: string } } };
type BookmarkData = { news: unknown[]; pyqs: { pyqQuestionId: string }[] };
export function PyqDetail() {
  const { language } = useLanguage(); const t = translations[language];
  const { id } = useParams(); const query = useQuery({ queryKey: ['pyq', id], queryFn: () => getJson<Pyq>(`/pyqs/${id}`), enabled: Boolean(id) }); const bookmarks = useQuery({ queryKey: ['bookmarks'], queryFn: () => apiRequest<BookmarkData>('/bookmarks'), retry: false });
  const bookmark = useMutation({ mutationFn: () => apiRequest('/bookmarks', { method: 'POST', body: JSON.stringify({ type: 'pyq', id }) }), onSuccess: () => bookmarks.refetch() });
  if (query.isLoading) return <SkeletonList rows={2} label="Loading question" />; if (query.isError || !query.data) return <p className="rounded-xl bg-red-50 p-4 text-red-700">Question unavailable.</p>;
  const item = query.data; const stem = pick(language, item.questionEn, item.questionHi); const explanation = pick(language, item.explanationEn, item.explanationHi); const saved = bookmarks.data?.data.pyqs.some((entry) => entry.pyqQuestionId === id);
  return <article className="mx-auto max-w-3xl space-y-7"><BackButton to="/pyqs" where="PYQs" /><p className="text-sm text-pen">{item.paper.examination.name} · {item.paper.year} · {item.paper.paperName}</p><AnswerKeyNote kind={item.paper.answerKeyKind} />{item.format === 'DESCRIPTIVE' && <p className="text-sm text-slate-500">{[`Mains`, item.marks ? `${item.marks} marks` : '', item.wordLimit ? `${item.wordLimit} words` : ''].filter(Boolean).join(' · ')}</p>}{item.options.length > 0 && item.format !== 'DESCRIPTIVE' && id ? <PyqAnswer key={id} mode="PYQ" question={{ id, questionEn: item.questionEn, questionHi: item.questionHi, options: item.options, paper: item.paper }}><Link to={`/pyqs/solve?exclude=${id}`} className="btn-primary w-full sm:w-auto">{t.solveNext}</Link></PyqAnswer> : <><QuestionBody text={stem.text} lang={stem.lang} heading="h1" />{stem.fellBack && <p className="text-xs"><EnglishTag /></p>}{explanation.text && <section lang={explanation.lang} className="rounded-card bg-pen-soft p-6"><h2 className="text-xl">{t.explanation}</h2><p className="mt-2 whitespace-pre-line text-slate-700">{formatQuestion(explanation.text)}{explanation.fellBack && <EnglishTag />}</p></section>}</>}<button onClick={() => bookmark.mutate()} className="btn-ghost">{saved || bookmark.isSuccess ? t.saved : t.savePyq}</button></article>;
}
