import { SkeletonList } from '../components/Skeleton';
import { useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { getJson } from '../lib/api';
import { formatMarks } from '../lib/progress';
import { SHORTCUT_HINT } from '../lib/shortcuts';
import { BackButton } from '../components/BackButton';
import { PyqAnswer, type Reply } from '../components/PyqAnswer';
import { SolveResult, type SolveOutcome, type SolveQuestion } from '../components/solve/SolveResult';

type Next = { question: (SolveQuestion & { paper: { year: number; paperName: string; answerKeyKind?: string; examination: { name: string } } }) | null; scheme: { marksPerQuestion: number; negativeMarks: number } | null; remaining: number };
const filterKeys = ['year', 'currentAffairs', 'caType', 'format', 'subjectId'] as const;

/**
 * The solve flow: one past question at a time, marked like the exam. Answer (or skip) and the next unsolved question follows,
 * within the filters carried over from the PYQ list. A running tally for the session sits on top; when the set runs out, or the
 * student ends it, the result view shows marks, where they went, and a way back over the mistakes.
 */
export function Solve() {
  const [params] = useSearchParams();
  const initial = (params.get('exclude') ?? '').split(',').filter(Boolean);
  const [seen, setSeen] = useState<string[]>(initial);
  const [results, setResults] = useState<SolveOutcome[]>([]);
  const [flagged, setFlagged] = useState<string[]>([]);
  const [ended, setEnded] = useState(false);
  const scheme = useRef<Next['scheme']>(null);
  const query = new URLSearchParams(); for (const key of filterKeys) { const value = params.get(key); if (value) query.set(key, value); }
  const exclude = seen.length ? `&exclude=${seen.join(',')}` : '';
  const next = useQuery({ queryKey: ['solve-next', query.toString(), seen.join(',')], queryFn: () => getJson<Next>(`/practice/next?${query}${exclude}`), staleTime: Infinity, gcTime: 0 });
  const back = `/pyqs${query.toString() ? `?${query}` : ''}`;
  const data = next.data; const question = data?.question;
  if (data?.scheme) scheme.current = data.scheme;
  const answered = results.filter((result) => result.outcome !== 'skipped');
  const tally = { answered: answered.length, correct: results.filter((r) => r.outcome === 'correct').length, wrong: results.filter((r) => r.outcome === 'wrong').length, skipped: results.length - answered.length, marks: results.reduce((sum, r) => sum + r.points, 0) };
  const record = (reply: Reply) => { if (question) setResults((all) => [...all, { question, outcome: reply.outcome, points: reply.points }]); };
  const advance = () => { if (question) setSeen((ids) => [...ids, question.id]); };
  const toggleFlag = () => { if (question) setFlagged((ids) => (ids.includes(question.id) ? ids.filter((id) => id !== question.id) : [...ids, question.id])); };
  if (next.isLoading) return <SkeletonList rows={2} label="Loading question" />;
  if (next.isError) return <p role="alert" className="rounded-xl bg-bad-soft p-4 text-bad">Could not load the next question. Reload the page to try again.</p>;
  const finished = ended || !question;
  const done = seen.length - initial.length;
  const total = done + (data?.remaining ?? 0);
  return <section className="mx-auto max-w-3xl space-y-5">
    <div className="flex items-start justify-between gap-3"><BackButton to={back} where="PYQs" />{data && !finished && <p className="text-sm text-muted">{data.remaining} left in this set</p>}</div>
    <p className="text-sm font-medium text-pen">Solve mode: marked like the exam</p>
    <div className="card flex flex-wrap items-center gap-x-5 gap-y-1 px-4 py-3 text-sm" aria-label="This session">
      <span><strong>{tally.answered}</strong> answered</span><span><strong className="text-ok">{tally.correct}</strong> right</span><span><strong className="text-bad">{tally.wrong}</strong> wrong</span><span><strong>{tally.skipped}</strong> skipped</span><span className="ml-auto font-semibold">{formatMarks(tally.marks)} marks</span>
    </div>
    {!finished && total > 0 && <div className="space-y-1"><p className="text-sm font-semibold text-pen">Question {done + 1} of {total}</p><div role="progressbar" aria-label="Progress through this set" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done} className="h-2 overflow-hidden rounded-full bg-line"><div className="h-full rounded-full bg-pen transition-[width]" style={{ width: `${(done / total) * 100}%` }} /></div></div>}
    {finished ? (results.length === 0 && !ended ? <div className="card space-y-3 p-8 text-center"><h2>No unsolved questions here.</h2><p className="mx-auto text-muted">Every question matching these filters is already solved, or none is published yet.</p><Link to="/pyqs" className="btn-primary">Choose another set</Link></div> : <SolveResult results={results} flagged={flagged} hasScheme={Boolean(scheme.current)} />) : <>
      <p className="text-sm text-muted">{question.paper.examination.name} · {question.paper.year} · {question.paper.paperName}{data?.scheme ? ` · ${formatMarks(data.scheme.marksPerQuestion)} right, ${formatMarks(-data.scheme.negativeMarks)} wrong, 0 skipped` : ' · No marking scheme set, scored 1 for right and 0 otherwise'}</p>
      <PyqAnswer key={question.id} question={question} mode="PYQ" shortcuts onAnswered={record} onSkip={(reply) => { record(reply); advance(); }}>
        <button type="button" data-next onClick={advance} className="btn-primary w-full sm:w-auto">Next question</button>
      </PyqAnswer>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1"><button type="button" aria-pressed={flagged.includes(question.id)} onClick={toggleFlag} className="min-h-[44px] text-sm font-medium text-pen underline">{flagged.includes(question.id) ? 'Flagged for review' : 'Flag for review'}</button><button type="button" onClick={() => setEnded(true)} className="min-h-[44px] text-sm text-muted underline">End this set</button></div>
      <p className="text-sm text-muted">{SHORTCUT_HINT}</p>
    </>}
  </section>;
}
