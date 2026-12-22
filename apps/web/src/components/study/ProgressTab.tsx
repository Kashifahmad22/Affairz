import { Link } from 'react-router-dom';
import { SkeletonList } from '../Skeleton';
import { useProgress } from '../../lib/progress';
import { useSignedIn } from '../../lib/session';
import { AnswersSummary } from '../progress/AnswersSummary';
import { SubjectPerformance } from '../progress/SubjectPerformance';
import { Consistency } from '../progress/Consistency';
import { WeekComparison } from '../progress/WeekComparison';
import { NextStep } from '../progress/NextStep';
import { Progress as DeviceFlashcards } from './Progress';

const nextPath = '%2Fstudy%3Ftab%3Dprogress';

/** Account progress (from saved answers) above the flashcard progress kept on this device. The two are never mixed in one figure. */
export function ProgressTab({ month }: { month: string }) {
  const signedIn = useSignedIn();
  const query = useProgress();
  const p = query.data;
  return <div className="space-y-6">
    {!signedIn ? <div className="card space-y-3 p-6"><p>Sign in to see your progress from the questions you answer.</p><div className="flex flex-col gap-2 sm:flex-row"><Link to={`/login?next=${nextPath}`} className="btn-primary">Sign in</Link><Link to={`/signup?next=${nextPath}`} className="btn-ghost">Create account</Link></div></div>
      : query.isLoading ? <SkeletonList rows={2} label="Loading your progress" />
      : query.isError || !p ? <div role="alert" className="space-y-3 rounded-2xl bg-bad-soft p-4 text-bad"><p>Could not load your progress. Please try again.</p><button type="button" onClick={() => void query.refetch()} className="btn-ghost min-h-[44px]">Try again</button></div>
      : p.totals.attempted + p.repeats === 0 ? <p className="rounded-2xl border border-dashed border-line bg-surface p-8 text-faint">No answers saved yet. Answer a question in <Link to="/practice" className="text-pen underline">Practice</Link> and your progress will appear here.</p>
      : <>{p.truncated && <p data-testid="progress-truncated" className="rounded-2xl border border-warn/40 bg-warn-soft p-3 text-sm text-warn">Your answer history is longer than we can read in full, so these figures use only your newest answers and may differ from your full history.</p>}<div className="grid gap-6 md:grid-cols-2"><AnswersSummary progress={p} /><WeekComparison progress={p} /></div><SubjectPerformance bySubject={p.bySubject} /><Consistency progress={p} /><NextStep bySubject={p.bySubject} /></>}
    <section aria-labelledby="progress-device" className="space-y-3">
      <h2 id="progress-device" className="text-lg font-semibold">Flashcards (this device only)</h2>
      <p className="text-sm text-muted">Flashcard marks stay on this device and are not part of the figures above. The month filter applies to flashcards only.</p>
      <DeviceFlashcards month={month} />
    </section>
    <p className="text-sm text-faint">Not tracked: time spent, articles read, and Study quiz answers.</p>
  </div>;
}
