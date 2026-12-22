import { answerCounts } from '../../lib/insights';
import type { Progress } from '../../lib/progress';

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** What the student has saved, with the counts behind every percentage. Retries are saved but not counted again. */
export function AnswersSummary({ progress }: { progress: Pick<Progress, 'totals' | 'repeats'> }) {
  const c = answerCounts(progress);
  return <section aria-labelledby="progress-answers" className="card space-y-3 p-5">
    <h2 id="progress-answers" className="text-lg font-semibold">Your answers (saved to your account)</h2>
    <p>{plural(c.saved, 'answer', 'answers')} saved · {c.counted} counted</p>
    <p className="text-sm text-muted">Counted means the first answer to each question, in each mode. Retries are saved but not counted again.</p>
    <p>{c.accuracy.percent === null ? 'No scored answers yet.' : `${c.correct} of ${plural(c.scored, 'scored answer', 'scored answers')} right (${c.accuracy.percent}%)`}</p>
    <p className="text-sm text-muted">{c.skipped} skipped · {c.unscored} without an answer key (these are not in the percentage)</p>
  </section>;
}
