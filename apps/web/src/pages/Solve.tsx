import { SkeletonList } from '../components/Skeleton';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { getJson } from '../lib/api';
import { formatMarks } from '../lib/progress';
import { BackButton } from '../components/BackButton';
import { PyqAnswer, type AnswerableQuestion, type Reply } from '../components/PyqAnswer';

type Next = { question: (AnswerableQuestion & { paper: { year: number; paperName: string; answerKeyKind?: string; examination: { name: string } } }) | null; scheme: { marksPerQuestion: number; negativeMarks: number } | null; remaining: number };
const filterKeys = ['year', 'currentAffairs', 'caType', 'format', 'subjectId'] as const;

/**
 * The solve flow: one past question at a time, marked like the exam. Answer (or skip) and the next unsolved question follows,
 * within the filters carried over from the PYQ list. A running tally for the session sits on top.
 */
export function Solve() {
  const [params] = useSearchParams();
  const initial = (params.get('exclude') ?? '').split(',').filter(Boolean);
  const [seen, setSeen] = useState<string[]>(initial);
  const [session, setSession] = useState({ answered: 0, correct: 0, wrong: 0, skipped: 0, marks: 0 });
  const query = new URLSearchParams(); for (const key of filterKeys) { const value = params.get(key); if (value) query.set(key, value); }
  const exclude = seen.length ? `&exclude=${seen.join(',')}` : '';
  const next = useQuery({ queryKey: ['solve-next', query.toString(), seen.join(',')], queryFn: () => getJson<Next>(`/practice/next?${query}${exclude}`), staleTime: Infinity, gcTime: 0 });
  const back = `/pyqs${query.toString() ? `?${query}` : ''}`;
  const data = next.data; const question = data?.question;
  const record = (reply: Reply) => setSession((s) => ({ answered: s.answered + 1, correct: s.correct + (reply.outcome === 'correct' ? 1 : 0), wrong: s.wrong + (reply.outcome === 'wrong' ? 1 : 0), skipped: s.skipped, marks: s.marks + reply.points }));
  const advance = () => { if (question) setSeen((ids) => [...ids, question.id]); };
  if (next.isLoading) return <SkeletonList rows={2} label="Loading question" />;
  if (next.isError) return <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-700">Could not load the next question. Reload the page to try again.</p>;
  return <section lang="en" className="mx-auto max-w-3xl space-y-5">
    <div className="flex items-start justify-between gap-3"><BackButton to={back} where="PYQs" />{data && <p className="text-sm text-slate-600">{data.remaining} left in this set</p>}</div>
    <div className="card flex flex-wrap items-center gap-x-5 gap-y-1 px-4 py-3 text-sm" aria-label="This session">
      <span><strong>{session.answered}</strong> answered</span><span><strong className="text-ok">{session.correct}</strong> right</span><span><strong className="text-bad">{session.wrong}</strong> wrong</span><span><strong>{session.skipped}</strong> skipped</span><span className="ml-auto font-semibold">{formatMarks(session.marks)} marks</span>
    </div>
    {!question ? <div className="card space-y-3 p-8 text-center"><h2>{session.answered + session.skipped > 0 ? 'You have finished this set.' : 'No unsolved questions here.'}</h2><p className="mx-auto text-slate-600">{session.answered + session.skipped > 0 ? `You scored ${formatMarks(session.marks)} marks.` : 'Every question matching these filters is already solved, or none is published yet.'}</p><Link to="/pyqs" className="btn-primary">Choose another set</Link></div> : <>
      <p className="text-sm text-slate-600">{question.paper.examination.name} · {question.paper.year} · {question.paper.paperName}{data?.scheme ? ` · ${formatMarks(data.scheme.marksPerQuestion)} right, ${formatMarks(-data.scheme.negativeMarks)} wrong, 0 skipped` : ' · No marking scheme set, scored 1 for right and 0 otherwise'}</p>
      <PyqAnswer key={question.id} question={question} mode="PYQ" onAnswered={record} onSkip={() => { setSession((s) => ({ ...s, skipped: s.skipped + 1 })); advance(); }}>
        <button type="button" onClick={advance} className="btn-primary w-full sm:w-auto">Next question</button>
      </PyqAnswer>
    </>}
  </section>;
}
