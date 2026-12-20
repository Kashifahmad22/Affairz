import { useEffect, useState } from 'react';
import { useProgress } from '../../lib/progress';
import { loadDays, streakStats } from '../../lib/study';

export function Streak() {
  const server = useProgress();
  const [days, setDays] = useState(loadDays);
  useEffect(() => { const update = () => setDays(loadDays()); window.addEventListener('affairz-study', update); return () => window.removeEventListener('affairz-study', update); }, []);
  const { current, best, studiedToday } = server.data?.streak ?? streakStats(days);
  return <p role="status" className="card px-4 py-3 text-sm text-ink md:px-5"><strong className="text-lg text-pen">{current}-day streak</strong> · best {best} · {studiedToday ? 'You have studied today.' : current > 0 ? 'Study today to keep it going.' : 'Study a card or quiz question to start one.'}</p>;
}
