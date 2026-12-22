import { useEffect, useState } from 'react';
import { useProgress } from '../../lib/progress';
import { useSignedIn } from '../../lib/session';
import { loadDays, streakStats } from '../../lib/study';

const frame = 'card px-4 py-3 text-sm text-ink md:px-5';

/**
 * Signed in: the account streak only (days you saved an answer to a question), a plain placeholder while it loads and nothing if it
 * fails, so device-only data is never shown as the account's. Visitors: a streak from this device's flashcard days, labelled as such.
 */
export function Streak() {
  const signedIn = useSignedIn();
  const server = useProgress();
  const [days, setDays] = useState(loadDays);
  useEffect(() => { const update = () => setDays(loadDays()); window.addEventListener('affairz-study', update); return () => window.removeEventListener('affairz-study', update); }, []);
  if (signedIn) {
    if (server.isError) return null;
    if (!server.data) return <p role="status" className={`${frame} text-muted`}>Loading your streak…</p>;
    const { current, best, studiedToday } = server.data.streak;
    return <p role="status" className={frame}><strong className="text-lg text-pen">{current}-day streak</strong> · best {best} · {studiedToday ? 'You saved an answer today.' : current > 0 ? 'Save an answer today to keep it going.' : 'Save an answer to a question to start a streak.'}</p>;
  }
  const { current, best, studiedToday } = streakStats(days);
  return <p role="status" className={frame}><strong className="text-lg text-pen">{current}-day streak</strong> on this device · best {best} · {studiedToday ? 'You have studied today.' : current > 0 ? 'Study today to keep it going.' : 'Study a card or quiz question to start one.'}</p>;
}
