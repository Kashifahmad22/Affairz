import * as React from 'react';
import { Link } from 'react-router-dom';
import { BackButton } from '../BackButton';
import { ResultBreakdown } from './ResultBreakdown';
import { ReviewPass } from './ReviewPass';
import { resultSummary } from '../../lib/resultSummary';
import { reviewSets } from '../../lib/reviewSets';
import type { SessionResult, Setup } from '../../lib/practiceSession';

type Review = 'mistakes' | 'flagged' | null;

export function Summary({ results, flagged, setup, onAgain, onChange, busy }: { results: SessionResult[]; flagged: string[]; setup: Setup; onAgain: () => void; onChange: () => void; busy: boolean }) {
  const totals = resultSummary(results.map((result) => ({ outcome: result.outcome, points: result.points, subject: result.question.subject, format: result.question.format })));
  const { mistakes: review, flagged: flaggedOnly } = reviewSets(results, flagged);
  const signedIn = Boolean(localStorage.getItem('affairz_token'));
  const [reviewing, setReviewing] = React.useState<Review>(null);
  const heading = React.useRef<HTMLHeadingElement>(null);
  const mistakesButton = React.useRef<HTMLButtonElement>(null);
  const flaggedButton = React.useRef<HTMLButtonElement>(null);
  const returned = React.useRef<Review>(null);
  React.useEffect(() => { if (reviewing) return; if (returned.current) { (returned.current === 'flagged' ? flaggedButton : mistakesButton).current?.focus(); returned.current = null; } else heading.current?.focus(); }, [reviewing]);
  if (reviewing) return <section className="mx-auto max-w-3xl space-y-6"><ReviewPass label={reviewing === 'flagged' ? 'Review flagged' : 'Review mistakes'} items={(reviewing === 'flagged' ? flaggedOnly : review).map((result) => ({ kind: result.question.kind, question: result.question }))} onDone={() => { returned.current = reviewing; setReviewing(null); }} /></section>;
  return <section className="mx-auto max-w-3xl space-y-6">
    <BackButton to="/practice" where="practice setup" onClick={onChange} />
    {results.length === 0 ? <div className="card space-y-3 p-6 text-center"><h1 ref={heading} tabIndex={-1} className="font-sans text-sm font-semibold tracking-normal text-pen outline-none">Set ended</h1><p className="text-muted">You ended the set before answering anything, so there is no score yet.</p></div> :
    <div className="card space-y-3 p-6 text-center"><h1 ref={heading} tabIndex={-1} className="font-sans text-sm font-semibold tracking-normal text-pen outline-none">Set complete</h1>
      <p className="font-display text-5xl font-bold">{totals.correct} / {totals.total}</p>
      <p className="text-muted">{totals.scored ? `${totals.accuracy}% of the questions you answered were right · ${totals.points} point${totals.points === 1 ? '' : 's'}` : 'You skipped every question, so there is no accuracy to show.'}</p>
      <div className="mx-auto grid max-w-sm grid-cols-3 gap-2 text-sm"><span className="rounded-xl bg-ok-soft p-2 text-ok"><strong className="block text-lg">{totals.correct}</strong>right</span><span className="rounded-xl bg-bad-soft p-2 text-bad"><strong className="block text-lg">{totals.wrong}</strong>wrong</span><span className="rounded-xl bg-chip p-2 text-ink"><strong className="block text-lg">{totals.skipped}</strong>skipped</span></div>
      {!signedIn && <p className="text-sm text-muted"><Link to="/signup?next=/practice" className="font-medium text-pen underline">Create an account</Link> to save your points and keep a daily streak.</p>}
    </div>}
    <div className="flex flex-col gap-2 sm:flex-row">{review.length > 0 && <button ref={mistakesButton} type="button" onClick={() => setReviewing('mistakes')} className="btn-primary">Review mistakes ({review.length})</button>}{flaggedOnly.length > 0 && <button ref={flaggedButton} type="button" onClick={() => setReviewing('flagged')} className={review.length > 0 ? 'btn-ghost' : 'btn-primary'}>Review flagged ({flaggedOnly.length})</button>}<button type="button" onClick={onAgain} disabled={busy} className={review.length + flaggedOnly.length > 0 ? 'btn-ghost' : 'btn-primary'}>{busy ? 'Loading…' : `Practice ${setup.count} more`}</button><button type="button" onClick={onChange} className="btn-ghost">Change filters</button></div>
    <ResultBreakdown summary={totals} />
    {review.length > 0 && <section className="card p-5"><h2>Worth another look</h2><ul className="mt-3 divide-y divide-line">{review.map((result) => { const answer = result.question.options.find((option) => option.label === result.correctLabel); return <li key={result.question.id} className="space-y-1 py-3">
      <p className="line-clamp-3 whitespace-pre-line font-medium">{result.question.questionEn}</p>
      {answer && <p className="text-sm text-ok">Answer: {answer.label}. {answer.textEn}</p>}
      {result.outcome === 'skipped' && <p className="text-sm text-muted">Skipped</p>}
      <p className="text-sm">{result.question.kind === 'PYQ' ? <Link to={`/pyqs/${result.question.id}`} className="text-pen underline">Open this question</Link> : result.question.article && <Link to={`/news/${result.question.article.id}`} className="text-pen underline">Read the article</Link>}</p></li>; })}</ul></section>}
  </section>;
}
