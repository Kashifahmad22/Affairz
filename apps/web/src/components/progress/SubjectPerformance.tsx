import { MIN_SCORED_ANSWERS } from '../../lib/nextAction';
import { subjectRows } from '../../lib/insights';
import type { Progress } from '../../lib/progress';

/**
 * One row per subject, from counted answers only. A subject is judged only from MIN_SCORED_ANSWERS scored answers; below that the
 * figures are shown without a verdict. "Unclassified" never gets advice. Bars are decoration: the figures are text.
 */
export function SubjectPerformance({ bySubject }: { bySubject: Progress['bySubject'] }) {
  const rows = subjectRows(bySubject);
  if (!rows.length) return null;
  return <section aria-labelledby="progress-subjects" className="card space-y-3 p-5">
    <h2 id="progress-subjects" className="text-lg font-semibold">Subjects</h2>
    <ul className="space-y-4">{rows.map((row) => {
      const { correct, scored, percent } = row.accuracy;
      return <li key={row.subject}>
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <span className="font-medium">{row.subject}</span>
          <span className="text-sm">{percent === null ? 'No scored answers yet' : `${correct} of ${scored} scored ${scored === 1 ? 'answer' : 'answers'} right (${percent}%)`}</span>
        </div>
        {row.status === 'judged' && percent !== null && <div aria-hidden="true" className="mt-2 h-2 overflow-hidden rounded-full bg-chip"><div className="h-full bg-pen" style={{ width: `${percent}%` }} /></div>}
        {row.status === 'too-few' && row.subject !== 'Unclassified' && percent !== null && <p className="mt-1 text-sm text-muted">Too few answers to judge ({scored} scored so far, {MIN_SCORED_ANSWERS} needed).</p>}
        {row.weak && row.subject !== 'Unclassified' && <p className="mt-1 text-sm">Needs practice: fewer than 60% of scored answers are right.</p>}
      </li>;
    })}</ul>
    <p className="text-sm text-faint">A current affairs article tagged with several subjects counts toward the first of them alphabetically.</p>
  </section>;
}
