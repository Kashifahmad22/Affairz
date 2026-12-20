import { Link } from 'react-router-dom';
import { BackButton } from '../BackButton';
import { summarize, type SessionResult, type Setup } from '../../lib/practiceSession';

export function Summary({ results, setup, onAgain, onChange, busy }: { results: SessionResult[]; setup: Setup; onAgain: () => void; onChange: () => void; busy: boolean }) {
  const totals = summarize(results);
  const review = results.filter((result) => result.outcome === 'wrong' || result.outcome === 'skipped');
  const signedIn = Boolean(localStorage.getItem('affairz_token'));
  return <section className="mx-auto max-w-3xl space-y-6">
    <BackButton to="/practice" where="practice setup" onClick={onChange} />
    <div className="card space-y-3 p-6 text-center"><p className="text-sm font-semibold text-pen">Set complete</p>
      <p className="font-display text-5xl font-bold">{totals.correct} / {totals.total}</p>
      <p className="text-muted">{totals.accuracy}% of the questions you answered were right · {totals.points} point{totals.points === 1 ? '' : 's'}</p>
      <div className="mx-auto grid max-w-sm grid-cols-3 gap-2 text-sm"><span className="rounded-xl bg-ok-soft p-2 text-ok"><strong className="block text-lg">{totals.correct}</strong>right</span><span className="rounded-xl bg-bad-soft p-2 text-bad"><strong className="block text-lg">{totals.wrong}</strong>wrong</span><span className="rounded-xl bg-chip p-2 text-ink"><strong className="block text-lg">{totals.skipped}</strong>skipped</span></div>
      {!signedIn && <p className="text-sm text-muted"><Link to="/signup?next=/practice" className="font-medium text-pen underline">Create an account</Link> to save your points and keep a daily streak.</p>}
    </div>
    <div className="flex flex-col gap-2 sm:flex-row"><button type="button" onClick={onAgain} disabled={busy} className="btn-primary">{busy ? 'Loading…' : `Practice ${setup.count} more`}</button><button type="button" onClick={onChange} className="btn-ghost">Change filters</button></div>
    {review.length > 0 && <section className="card p-5"><h2>Worth another look</h2><ul className="mt-3 divide-y divide-line">{review.map((result) => { const answer = result.question.options.find((option) => option.label === result.correctLabel); return <li key={result.question.id} className="space-y-1 py-3">
      <p className="line-clamp-3 whitespace-pre-line font-medium">{result.question.questionEn}</p>
      {answer && <p className="text-sm text-ok">Answer: {answer.label}. {answer.textEn}</p>}
      {result.outcome === 'skipped' && <p className="text-sm text-muted">Skipped</p>}
      <p className="text-sm">{result.question.kind === 'PYQ' ? <Link to={`/pyqs/${result.question.id}`} className="text-pen underline">Open this question</Link> : result.question.article && <Link to={`/news/${result.question.article.id}`} className="text-pen underline">Read the article</Link>}</p></li>; })}</ul></section>}
  </section>;
}
