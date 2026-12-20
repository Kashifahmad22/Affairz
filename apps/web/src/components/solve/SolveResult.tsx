import * as React from 'react';
import { Link } from 'react-router-dom';
import { ResultBreakdown } from '../practice/ResultBreakdown';
import { ReviewPass } from '../practice/ReviewPass';
import { resultSummary } from '../../lib/resultSummary';
import { reviewSets } from '../../lib/reviewSets';
import { formatMarks } from '../../lib/progress';
import type { AnswerableQuestion } from '../PyqAnswer';
import type { Reply } from '../PyqAnswer';

export type SolveQuestion = AnswerableQuestion & { format?: string; subject?: { nameEn: string } | null };
export type SolveOutcome = { question: SolveQuestion; outcome: Reply['outcome']; points: number };

/** The end of a solve set: marks as the exam would give them, where they went, and a way back over the mistakes. */
type Review = 'mistakes' | 'flagged' | null;

export function SolveResult({ results, flagged, hasScheme, chooseAnother = '/pyqs' }: { results: SolveOutcome[]; flagged: string[]; hasScheme: boolean; chooseAnother?: string }) {
  const summary = resultSummary(results.map((result) => ({ outcome: result.outcome, points: result.points, subject: result.question.subject?.nameEn, format: result.question.format })));
  const { mistakes, flagged: flaggedOnly } = reviewSets(results, flagged);
  const [reviewing, setReviewing] = React.useState<Review>(null);
  const heading = React.useRef<HTMLHeadingElement>(null);
  const mistakesButton = React.useRef<HTMLButtonElement>(null);
  const flaggedButton = React.useRef<HTMLButtonElement>(null);
  const returned = React.useRef<Review>(null);
  React.useEffect(() => { if (reviewing) return; if (returned.current) { (returned.current === 'flagged' ? flaggedButton : mistakesButton).current?.focus(); returned.current = null; } else heading.current?.focus(); }, [reviewing]);
  if (reviewing) return <ReviewPass label={reviewing === 'flagged' ? 'Review flagged' : 'Review mistakes'} items={(reviewing === 'flagged' ? flaggedOnly : mistakes).map((result) => ({ kind: 'PYQ' as const, question: result.question }))} onDone={() => { returned.current = reviewing; setReviewing(null); }} />;
  if (results.length === 0) return <div className="card space-y-3 p-8 text-center"><h1 ref={heading} tabIndex={-1} className="text-2xl outline-none md:text-3xl">You ended the set early.</h1><p className="mx-auto text-muted">You did not answer anything, so there is no score yet.</p><Link to={chooseAnother} className="btn-primary">Choose another set</Link></div>;
  return <div className="space-y-6">
    <div className="card space-y-3 p-8 text-center"><h1 ref={heading} tabIndex={-1} className="text-2xl outline-none md:text-3xl">You have finished this set.</h1><p className="mx-auto text-muted">You scored {formatMarks(summary.points)} marks.</p><p className="mx-auto text-muted">{summary.scored ? `${summary.accuracy}% of the questions you answered were right.` : 'Every question was skipped, so there is no accuracy to show.'}</p>
      <div className="mx-auto grid max-w-md grid-cols-3 gap-2 text-sm"><span className="rounded-xl bg-ok-soft p-2 text-ok"><strong className="block text-lg">{summary.correct}</strong>right</span><span className="rounded-xl bg-bad-soft p-2 text-bad"><strong className="block text-lg">{summary.wrong}</strong>wrong</span><span className="rounded-xl bg-chip p-2 text-ink"><strong className="block text-lg">{summary.skipped}</strong>skipped</span></div>
      {!hasScheme && <p className="text-sm text-muted">No marking scheme is set for these papers, so a right answer scored 1 and everything else 0.</p>}
    </div>
    <div className="flex flex-col gap-2 sm:flex-row">{mistakes.length > 0 && <button ref={mistakesButton} type="button" onClick={() => setReviewing('mistakes')} className="btn-primary">Review mistakes ({mistakes.length})</button>}{flaggedOnly.length > 0 && <button ref={flaggedButton} type="button" onClick={() => setReviewing('flagged')} className={mistakes.length > 0 ? 'btn-ghost' : 'btn-primary'}>Review flagged ({flaggedOnly.length})</button>}<Link to={chooseAnother} className={mistakes.length + flaggedOnly.length > 0 ? 'btn-ghost' : 'btn-primary'}>Choose another set</Link></div>
    <ResultBreakdown summary={summary} marks />
  </div>;
}
