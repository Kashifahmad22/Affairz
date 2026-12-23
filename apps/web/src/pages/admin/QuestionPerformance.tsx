import { useInfiniteQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { apiRequest } from '../../lib/api';
import { Alert } from '../../ui/Alert';
import { Button } from '../../ui/Button';
import { NeverTable, RatedTable } from './QuestionTable';
import { KINDS, VIEWS, kindFromParam, questionsPath, viewFromParam, type QuestionsData, type QuestionsPage } from './questionsModel';

const emptyText = { missed: 'No question has enough answers to rank yet.', 'worth-checking': 'No question is worth checking right now.', attempts: 'No student has answered a question of this kind yet.', never: 'Every published question of this kind has been answered.' } as const;

/** Which questions students miss, and which no one has tried. Counts only: no correct option, no explanation, no student. */
export function QuestionPerformance() {
  const [params, setParams] = useSearchParams();
  const kind = kindFromParam(params.get('kind')); const view = viewFromParam(params.get('view'));
  const choose = (key: 'kind' | 'view', value: string) => setParams((current) => { const next = new URLSearchParams(current); next.set(key, value); return next; }, { replace: true });
  const query = useInfiniteQuery({
    queryKey: ['admin-questions', kind, view], initialPageParam: '',
    queryFn: ({ pageParam }) => apiRequest<QuestionsData>(questionsPath(kind, view, pageParam)) as unknown as Promise<QuestionsPage>,
    getNextPageParam: (last) => last.meta?.nextCursor ?? undefined, staleTime: 60_000, retry: 1,
  });
  const pages = query.data?.pages ?? []; const rows = pages.flatMap((page) => page.data.rows); const first = pages[0]?.data;
  const current = VIEWS.find((v) => v.key === view)!;
  return <section aria-labelledby="qp-h" className="space-y-3">
    <div><h3 id="qp-h" className="text-lg">Question performance</h3>
      <p className="text-sm text-muted">How students did on each question, from their first answer only. Student accounts only.</p></div>
    <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
      <label className="block"><span className="text-sm font-medium">Kind of question</span>
        <select value={kind} onChange={(e) => choose('kind', e.target.value)} className="field mt-1 block">{KINDS.map((k) => <option key={k.key} value={k.key}>{k.label}</option>)}</select></label>
      <label className="block"><span className="text-sm font-medium">Show</span>
        <select value={view} onChange={(e) => choose('view', e.target.value)} className="field mt-1 block">{VIEWS.map((v) => <option key={v.key} value={v.key}>{v.label}</option>)}</select></label>
    </div>
    <p className="text-sm text-muted">{current.blurb}</p>
    {query.isError && <Alert tone="danger" title="Could not load the question figures"><Button variant="secondary" onClick={() => void query.refetch()}>Try again</Button></Alert>}
    {query.isPending && <p role="status">Loading the question figures…</p>}
    {query.isSuccess && rows.length === 0 && <p className="card p-4">{emptyText[view]}</p>}
    {rows.length > 0 && <>
      <p className="text-sm text-muted" role="status">Showing {rows.length} of {first!.total} {first!.total === 1 ? 'question' : 'questions'}.{first!.withheldForTooFewAnswers ? ` ${first!.withheldForTooFewAnswers} more ${first!.withheldForTooFewAnswers === 1 ? 'has' : 'have'} too few answers to rank; see Most answered.` : ''}</p>
      {view === 'never' ? <NeverTable rows={rows} /> : <RatedTable rows={rows} label={`${current.label}, ${KINDS.find((k) => k.key === kind)!.label.toLowerCase()}`} />}
    </>}
    {query.hasNextPage && <Button variant="secondary" onClick={() => void query.fetchNextPage()} disabled={query.isFetchingNextPage}>{query.isFetchingNextPage ? 'Loading…' : 'Show more'}</Button>}
    {first?.definitions && <details className="text-sm"><summary className="min-h-11 cursor-pointer py-2 text-pen">How this is counted</summary>
      <p className="text-muted">{first.definitions.counted}</p><p className="pt-1 text-muted">{first.definitions.rates}</p><p className="pt-1 text-muted">{first.definitions.worthChecking}</p></details>}
  </section>;
}
