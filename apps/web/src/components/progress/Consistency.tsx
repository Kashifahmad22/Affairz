import { activeDays } from '../../lib/insights';
import type { Progress } from '../../lib/progress';

const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`;

/** How often the student saved an answer. Only saved answers count; flashcard activity on this device is never included. */
export function Consistency({ progress }: { progress: Pick<Progress, 'days' | 'today' | 'streak'> }) {
  const week = activeDays(progress.days, progress.today, 7); const month = activeDays(progress.days, progress.today, 30);
  return <section aria-labelledby="progress-consistency" className="card space-y-2 p-5">
    <h2 id="progress-consistency" className="text-lg font-semibold">Consistency</h2>
    <p>{month === 0 ? 'No answers in the last 30 days.' : `Answered on ${week} of the last 7 days · ${month} of the last 30`}</p>
    <p>Streak {days(progress.streak.current)} (best {progress.streak.best})</p>
    <p className="text-sm text-muted">A streak counts the days in a row on which you saved an answer to a question.</p>
  </section>;
}
