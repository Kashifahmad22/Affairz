import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiRequest } from '../../lib/api';
import { formatMarks } from '../../lib/progress';
import { Button } from '../../ui/Button';
import { AccountActions } from './AccountActions';
import { dayText, shortId, type UserSummary } from './usersModel';

function Fact({ label, value }: { label: string; value: React.ReactNode }) {
  return <div className="rounded-control border border-edge bg-surface p-3"><dt className="text-sm text-muted">{label}</dt><dd className="font-display text-xl font-bold tabular-nums">{value}</dd></div>;
}

/** Shows the start of the account id and copies the whole id for a support note. Says so if the browser will not let a page copy. */
function CopyId({ id }: { id: string }) {
  const [state, setState] = React.useState<'idle' | 'copied' | 'failed'>('idle');
  const copy = () => navigator.clipboard.writeText(id).then(() => setState('copied'), () => setState('failed'));
  return <p className="flex flex-wrap items-center gap-2 text-sm text-muted">Account ID <code className="rounded-control bg-raised px-1.5 py-0.5">{shortId(id)}…</code>
    <Button variant="secondary" onClick={() => void copy()}>Copy account ID</Button>
    <span role="status">{state === 'copied' ? 'Copied' : state === 'failed' ? 'Could not copy here. Select the address bar instead.' : ''}</span></p>;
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
    <CopyId id={s.user.id} />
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
    <AccountActions summary={s} />
    {s.truncated && <p className="text-sm text-muted">This student has more answers than can be read at once, so the figures cover the most recent ones only.</p>}
  </section>;
}
