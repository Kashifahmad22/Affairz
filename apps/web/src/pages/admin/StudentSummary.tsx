import { useQuery } from '@tanstack/react-query';
import { apiRequest } from '../../lib/api';
import { formatMarks } from '../../lib/progress';
import { dayText, type UserSummary } from './usersModel';

function Fact({ label, value }: { label: string; value: React.ReactNode }) {
  return <div className="rounded-control border border-edge bg-surface p-3"><dt className="text-sm text-muted">{label}</dt><dd className="font-display text-xl font-bold tabular-nums">{value}</dd></div>;
}

/** The figures this student sees on their own Progress page, as counts. The answer-by-answer working is in the audit below it. */
export function StudentSummary({ id }: { id: string }) {
  const query = useQuery({ queryKey: ['admin-user-summary', id], queryFn: () => apiRequest<UserSummary>(`/admin/users/${id}/summary`), staleTime: 30_000, retry: 1 });
  if (query.isError) return <p role="alert" className="rounded-xl bg-bad-soft p-3 text-bad">Could not load this student's summary.</p>;
  const s = query.data?.data;
  if (!s) return <p role="status">Loading the summary…</p>;
  const p = s.progress;
  return <section aria-labelledby="sum-h" className="card space-y-3 p-4">
    <h3 id="sum-h" className="text-lg">Summary</h3>
    <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
      <Fact label="Joined" value={dayText(s.user.createdAt)} />
      <Fact label="Last answered" value={dayText(s.lastAnsweredAt)} />
      <Fact label="Questions counted" value={p.totals.attempted} />
      <Fact label="Accuracy" value={p.totals.correct + p.totals.wrong ? `${p.totals.accuracy}%` : '–'} />
      <Fact label="PYQ marks" value={formatMarks(p.pyq.points)} />
      <Fact label="Day streak (now / best)" value={`${p.streak.current} / ${p.streak.best}`} />
      <Fact label="Saved items" value={s.bookmarks.pyq + s.bookmarks.articles} />
      <Fact label="Repeat answers" value={p.repeats} />
    </dl>
    {s.truncated && <p className="text-sm text-muted">This student has more answers than can be read at once, so the figures cover the most recent ones only.</p>}
  </section>;
}
