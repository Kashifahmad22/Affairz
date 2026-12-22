import * as React from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useInfiniteQuery } from '@tanstack/react-query';
import { getJson } from '../../lib/api';
import { useSignedIn } from '../../lib/session';
import { SkeletonList } from '../Skeleton';
import { ReviewPass } from '../practice/ReviewPass';
import { MistakeRow } from './MistakeRow';
import { REVISE_COUNT, loadCleared, markCleared, mistakeKey, mistakesQuery, parseFilters, visibleMistakes, type MistakePage } from '../../lib/mistakes';

const select = 'field';

export function MistakesTab({ subjectId }: { subjectId: string }) {
  const signedIn = useSignedIn();
  const [params, setParams] = useSearchParams();
  const filters = { ...parseFilters(params), subjectId };
  const [cleared, setCleared] = React.useState(loadCleared);
  const [pass, setPass] = React.useState<{ ids: string[]; cleared: number; storageFailed: boolean } | null>(null);
  const [outcome, setOutcome] = React.useState<{ cleared: number; of: number; storageFailed: boolean } | null>(null);
  const reviseButton = React.useRef<HTMLButtonElement>(null);
  const query = useInfiniteQuery({
    queryKey: ['mistakes', filters], enabled: signedIn, initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => getJson<MistakePage>(`/practice/mistakes?${mistakesQuery(filters, pageParam)}`),
    getNextPageParam: (last) => last.nextCursor,
  });
  const set = (key: string, value: string) => { const next = new URLSearchParams(params); if (value) next.set(key, value); else next.delete(key); setParams(next, { replace: true }); };
  const items = React.useMemo(() => visibleMistakes((query.data?.pages ?? []).flatMap((page) => page.items), cleared), [query.data, cleared]);
  const total = query.data?.pages[0]?.total ?? 0;
  const hidden = (query.data?.pages ?? []).reduce((n, page) => n + page.items.length, 0) - items.length;
  const truncated = query.data?.pages.some((page) => page.truncated) ?? false;
  const batch = items.slice(0, REVISE_COUNT);
  const wasRevising = React.useRef(false);
  React.useEffect(() => { if (pass) wasRevising.current = true; else if (wasRevising.current) { wasRevising.current = false; reviseButton.current?.focus(); } }, [pass]);

  if (!signedIn) return <div className="card space-y-3 p-6"><p>Sign in to see the questions you got wrong or skipped, and revise them.</p><div className="flex flex-col gap-2 sm:flex-row"><Link to="/login?next=/study%3Ftab%3Dmistakes" className="btn-primary">Sign in</Link><Link to="/signup?next=/study%3Ftab%3Dmistakes" className="btn-ghost">Create account</Link></div></div>;

  if (pass) {
    const questions = pass.ids.map((id) => items.find((item) => mistakeKey(item) === id) ?? null).filter((item): item is NonNullable<typeof item> => !!item);
    const record = { ...pass };
    return <section className="space-y-4">
      <ReviewPass label="Revise mistakes" items={questions.map((item) => ({ kind: item.kind, question: item.question }))}
        onResult={(entry, reply) => { if (reply.outcome !== 'correct') return; const key = `${entry.kind}:${entry.question.id}`; const stored = markCleared(key); record.cleared += 1; if (!stored) record.storageFailed = true; setPass((current) => current && { ...current, cleared: record.cleared, storageFailed: record.storageFailed }); }}
        onDone={() => { setCleared(loadCleared()); setOutcome({ cleared: record.cleared, of: pass.ids.length, storageFailed: record.storageFailed }); setPass(null); }} />
    </section>;
  }

  return <div className="space-y-4">
    <div className="grid grid-cols-2 gap-2 md:flex">
      <select aria-label="Question type" value={filters.kind} onChange={(e) => set('kind', e.target.value)} className={select}><option value="">All questions</option><option value="PYQ">Past questions</option><option value="CA">Current affairs</option></select>
      <select aria-label="What went wrong" value={filters.outcome} onChange={(e) => set('outcome', e.target.value)} className={select}><option value="">Any outcome</option><option value="wrong">Answered wrong</option><option value="skipped">Skipped</option></select>
    </div>
    {outcome && <p role="status" className="rounded-2xl bg-good-soft p-4 text-good">{outcome.storageFailed ? 'Your answers could not be remembered on this device. ' : ''}You cleared {outcome.cleared} of {outcome.of}. Cleared items are remembered on this device.</p>}
    {query.isLoading && <SkeletonList rows={3} label="Loading your mistakes" />}
    {query.isError && <div role="alert" className="space-y-3 rounded-2xl bg-bad-soft p-4 text-bad"><p>Could not load your mistakes. Please try again.</p><button type="button" onClick={() => void query.refetch()} className="btn-ghost min-h-[44px]">Try again</button></div>}
    {query.isSuccess && truncated && <p role="note" className="rounded-2xl border border-line bg-surface p-4 text-sm text-muted">Your history is long, so very old mistakes may not be listed.</p>}
    {query.isSuccess && items.length === 0 && <div className="rounded-2xl border border-dashed border-line bg-surface p-8 text-faint"><p>No mistakes to revise. Questions you get wrong or skip in practice will appear here.</p><Link to="/practice" className="btn-primary mt-4 inline-flex">Start practice</Link></div>}
    {query.isSuccess && items.length > 0 && <>
      <div className="flex flex-wrap items-center justify-between gap-3"><p role="status" className="text-sm text-muted">{Math.max(total - hidden, items.length)} to revise{query.hasNextPage ? `, ${items.length} shown` : ''}</p>
        <button ref={reviseButton} type="button" onClick={() => { setOutcome(null); setPass({ ids: batch.map(mistakeKey), cleared: 0, storageFailed: false }); }} className="btn-primary w-full sm:w-auto">Revise these ({batch.length})</button></div>
      <ul className="space-y-3">{items.map((item) => <MistakeRow key={mistakeKey(item)} item={item} />)}</ul>
      {query.hasNextPage && <button type="button" disabled={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()} className="btn-ghost min-h-[44px] w-full sm:w-auto">{query.isFetchingNextPage ? 'Loading…' : 'Show more'}</button>}
    </>}
  </div>;
}
