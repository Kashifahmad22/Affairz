import { weekComparison, MIN_WINDOW_ANSWERS, type DayTotals } from '../../lib/insights';
import type { Progress } from '../../lib/progress';

const line = (t: DayTotals) => `${t.correct} of ${t.answered} answers right (${t.percent}%)`;

/**
 * The last 7 days beside the 7 days before them. Shown only when both have enough answers to compare; it states the counts and
 * deliberately gives no verdict, arrow or colour. It counts every saved answer, retries included.
 */
export function WeekComparison({ progress }: { progress: Pick<Progress, 'days' | 'today'> }) {
  const w = weekComparison(progress.days, progress.today);
  return <section aria-labelledby="progress-weeks" className="card space-y-3 p-5">
    <h2 id="progress-weeks" className="text-lg font-semibold">Last 7 days and the 7 days before</h2>
    {w.comparable
      ? <dl className="space-y-1"><div className="flex flex-wrap justify-between gap-x-3"><dt>Last 7 days</dt><dd>{line(w.last)}</dd></div><div className="flex flex-wrap justify-between gap-x-3"><dt>The 7 days before</dt><dd>{line(w.previous)}</dd></div></dl>
      : <p>Not enough answers in one of the two weeks to compare (each week needs {MIN_WINDOW_ANSWERS}).</p>}
    <p className="text-sm text-muted">This counts every answer you saved, including retries.</p>
  </section>;
}
