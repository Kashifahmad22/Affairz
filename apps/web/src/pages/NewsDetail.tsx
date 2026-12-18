import { QuestionBody } from '../components/QuestionBody';
import { SkeletonList } from '../components/Skeleton';
import { Link, useParams } from 'react-router-dom';
import { useQuery, useMutation } from '@tanstack/react-query';
import * as React from 'react';
import { formatQuestion } from '../lib/questionText';
import { OptionButton } from '../components/OptionButton';
import { BackButton } from '../components/BackButton';
import { playCorrect, primeSound } from '../lib/sound';
import { apiRequest, getJson } from '../lib/api';
import { dayMonthYear } from '../lib/editions'; import { formatLabels, labelFor } from '../lib/patternLabels'; import { safeHref } from '../lib/safeHref';
type Detail = { id?: string; publishedAt?: string; headlineEn: string; headlineHi?: string; summaryEn: string; summaryHi?: string; contentEn: string; contentHi?: string; importantFacts?: string[]; sourceName: string; sourceUrl?: string; originalUrl?: string | null; fullText?: string | null; source?: { id: string; name: string; displayPolicy: string } | null; practiceQuestions?: PracticeQuestion[]; caType?: string | null; likelyFormats?: string[]; mappings: { relevanceNote?: string; pyqQuestion: { id: string; questionEn: string; paper: { year: number; paperName: string } } }[] };
type PracticeQuestion = { id: string; format: string; questionEn: string; options: { label: string; textEn: string }[] };
type BookmarkData = { news: { currentAffairId: string }[]; pyqs: unknown[] };
export function NewsDetail({ language }: { language: 'en' | 'hi' }) {
  const { id } = useParams(); const query = useQuery({ queryKey: ['news', id], queryFn: () => getJson<Detail>(`/news/${id}`), enabled: Boolean(id) }); const bookmarks = useQuery({ queryKey: ['bookmarks'], queryFn: () => apiRequest<BookmarkData>('/bookmarks'), retry: false });
  const bookmark = useMutation({ mutationFn: () => apiRequest('/bookmarks', { method: 'POST', body: JSON.stringify({ type: 'news', id }) }), onSuccess: () => bookmarks.refetch() });
  if (query.isLoading) return <SkeletonList rows={3} label="Loading article" />; if (query.isError || !query.data) return <p className="rounded-xl bg-red-50 p-4 text-red-700">Article unavailable.</p>;
  const item = query.data; const saved = bookmarks.data?.data.news.some((entry) => entry.currentAffairId === id);
  return <article className="mx-auto max-w-3xl space-y-8"><BackButton to="/news" where="current affairs" /><header><p className="text-sm font-semibold text-pen">Verified editorial brief{item.publishedAt ? ` · ${item.sourceName} · ${dayMonthYear(item.publishedAt.slice(0, 10))}` : ''}</p><h1 className="mt-3 text-4xl leading-tight md:text-5xl">{language === 'hi' && item.headlineHi ? item.headlineHi : item.headlineEn}</h1><p className="mt-5 text-xl text-slate-600">{language === 'hi' && item.summaryHi ? item.summaryHi : item.summaryEn}</p><button onClick={() => bookmark.mutate()} className="mt-4 rounded-full border border-pen px-4 py-2 text-sm text-pen">{saved || bookmark.isSuccess ? 'Saved' : 'Save article'}</button></header><div className="prose max-w-none whitespace-pre-wrap leading-8 text-slate-700">{language === 'hi' && item.contentHi ? item.contentHi : item.contentEn}</div>{item.importantFacts?.length ? <section className="card p-6"><h2 className="text-2xl">Important facts</h2><ul className="mt-4 list-disc space-y-2 pl-5">{item.importantFacts.map((fact) => <li key={fact}>{fact}</li>)}</ul></section> : null}{item.practiceQuestions?.length ? <NewsPractice questions={item.practiceQuestions} /> : null}{id ? <SimilarPyqs articleId={id} /> : null}<section><h2 className="text-2xl">Related PYQs</h2><div className="mt-4 space-y-3">{item.mappings.length ? item.mappings.map((mapping) => <Link to={`/pyqs/${mapping.pyqQuestion.id}`} key={mapping.pyqQuestion.id} className="block card p-5"><p className="text-sm text-pen">{mapping.pyqQuestion.paper.year} · {mapping.pyqQuestion.paper.paperName}</p><p className="mt-2 line-clamp-3 whitespace-pre-line font-medium">{formatQuestion(mapping.pyqQuestion.questionEn)}</p>{mapping.relevanceNote && <p className="mt-2 text-sm text-slate-500">Why it matters: {mapping.relevanceNote}</p>}</Link>) : <p className="rounded-xl border border-dashed p-5 text-slate-500">No verified related PYQs yet.</p>}</div></section>{item.fullText && <section><h2 className="text-2xl">Full text</h2><div className="mt-4 whitespace-pre-wrap leading-8 text-slate-700">{item.fullText}</div></section>}{safeHref(item.originalUrl ?? item.sourceUrl) && <a href={safeHref(item.originalUrl ?? item.sourceUrl)} target="_blank" rel="noopener noreferrer" className="inline-block rounded-full border border-pen px-4 py-2 text-sm text-pen">Read the original at {item.source?.name ?? item.sourceName}</a>}<p className="text-sm text-slate-500">Source: {safeHref(item.sourceUrl) ? <a className="text-pen underline" href={safeHref(item.sourceUrl)} target="_blank" rel="noopener noreferrer">{item.sourceName}</a> : item.sourceName}</p></article>;
}

function NewsPractice({ questions }: { questions: PracticeQuestion[] }) {
  return <section className="space-y-4"><div><h2 className="text-2xl">Practice on this news</h2><p className="text-sm text-slate-500">Practice questions written for this topic in the styles UPPCS uses. They are not previous-year questions.</p></div>{questions.map((question, index) => <PracticeItem key={question.id} number={index + 1} question={question} />)}</section>;
}

function PracticeItem({ number, question }: { number: number; question: PracticeQuestion }) {
  const [picked, setPicked] = React.useState<string>();
  const check = useMutation({ mutationFn: (label: string) => apiRequest<{ correct: boolean; correctLabel: string; explanationEn: string }>(`/news/practice/${question.id}/check`, { method: 'POST', body: JSON.stringify({ label }) }).then((response) => response.data), onMutate: (label) => setPicked(label), onSuccess: (r) => { if (r.correct) playCorrect(); } });
  const result = check.data;
  return <div className="space-y-3 card p-5"><p className="text-xs font-medium text-slate-500">Question {number}</p><QuestionBody text={question.questionEn} size="md" /><div className="space-y-2">{question.options.map((option) => <OptionButton key={option.label} label={option.label} text={option.textEn} state={result ? (option.label === result.correctLabel ? 'correct' : option.label === picked ? 'wrong' : 'muted') : 'idle'} disabled={Boolean(result) || check.isPending} onClick={() => { primeSound(); check.mutate(option.label); }} />)}</div>{check.isError && <p role="alert" className="text-sm text-red-700">Could not check the answer. Please try again.</p>}{result && <p role="status" className="rounded-lg bg-slate-50 p-3 text-sm"><strong>{result.correct ? 'Correct.' : `Not quite. The answer is ${result.correctLabel}.`}</strong> {result.explanationEn}</p>}</div>;
}

type Similar = { reason: string; question: { id: string; questionEn: string; format?: string; paper: { year: number; paperName: string } } };

/** Past questions with the same kind and subject as this article, found from the saved tags. */
function SimilarPyqs({ articleId }: { articleId: string }) {
  const query = useQuery({ queryKey: ['similar-pyqs', articleId], queryFn: () => getJson<Similar[]>(`/news/${articleId}/similar-pyqs`) });
  if (!query.data?.length) return null;
  return <section><h2 className="text-2xl">Past questions like this</h2><p className="text-sm text-slate-500">See how UPPCS has asked similar current affairs before.</p><div className="mt-4 space-y-3">{query.data.map(({ reason, question }) => <Link to={`/pyqs/${question.id}`} key={question.id} className="block card p-5"><p className="text-sm text-pen">{question.paper.year} · {question.paper.paperName}</p><div className="mt-2 flex flex-wrap gap-2 text-xs"><span className="rounded-full bg-mark-soft px-2 py-1">{reason}</span>{question.format && question.format !== 'DESCRIPTIVE' && <span className="rounded-full bg-slate-100 px-2 py-1">{labelFor(formatLabels, question.format)}</span>}</div><p className="mt-2 line-clamp-3 whitespace-pre-line font-medium">{formatQuestion(question.questionEn)}</p></Link>)}</div></section>;
}
