import { Link } from 'react-router-dom';
import { useLatestEditions } from '../../lib/editions';
import { useSubjects } from '../../lib/months';
import { chooseNextAction } from '../../lib/nextAction';
import { useProgress } from '../../lib/progress';
import { useSignedIn } from '../../lib/session';
import { Skeleton } from '../Skeleton';

/**
 * The one thing to do next, with the reason. The choice is made by fixed rules in `lib/nextAction.ts` from the student's own
 * progress and the newest daily edition. While those load a placeholder holds the space; if any of them fails the rules fall
 * through to the next one, so this block is never blank and never blocks the rest of the page.
 */
export function NextAction() {
  const signedIn = useSignedIn();
  const progress = useProgress();
  const subjects = useSubjects();
  const editions = useLatestEditions(6);
  if (progress.isLoading || editions.isLoading || (signedIn && subjects.isLoading)) {
    return <section aria-label="Your next step" aria-busy="true" className="card space-y-3 p-5 md:p-6"><Skeleton className="h-6 w-1/2" /><Skeleton className="h-4 w-4/5" /><Skeleton className="h-11 w-48" /></section>;
  }
  const action = chooseNextAction({ signedIn, progress: progress.data, subjects: subjects.data, latestEdition: editions.data?.[0] });
  return <section aria-labelledby="next-step-title" data-rule={action.rule} className="card flex flex-col gap-4 border-pen/40 bg-pen/5 p-5 md:flex-row md:items-center md:justify-between md:gap-8 md:p-6">
    <div className="max-w-2xl"><h2 id="next-step-title" className="text-2xl">{action.title}</h2><p className="mt-1 text-muted">{action.reason}</p></div>
    <Link to={action.to} className="btn-primary w-full shrink-0 md:w-auto">{action.button}</Link>
  </section>;
}
