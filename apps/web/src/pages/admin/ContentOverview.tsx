import { useQuery } from '@tanstack/react-query';
import { apiRequest } from '../../lib/api';
import { Alert } from '../../ui/Alert';
import { Button } from '../../ui/Button';
import { ContentCoverage } from './ContentCoverage';
import { ContentWork } from './ContentWork';
import { QuestionPerformance } from './QuestionPerformance';
import type { Content } from './contentModel';
import { istTime } from './overviewModel';

/** What content exists, where the gaps are and what waits for an editor. Counts only; no answer keys, source text or students. */
export function ContentOverview() {
  const query = useQuery({ queryKey: ['admin-content'], queryFn: () => apiRequest<Content>('/admin/insights/content'), staleTime: 60_000, retry: 1 });
  const d = query.data?.data;
  return <div className="space-y-6">
    <div><h2 className="text-2xl">Content</h2>
      <p className="text-sm text-muted">{d ? `As of ${istTime(d.asOf)}, India time. Counts of what exists today.` : 'Loading the latest figures.'}</p></div>
    {query.isError && <Alert tone="danger" title="Could not load the content figures"><Button variant="secondary" onClick={() => void query.refetch()}>Try again</Button></Alert>}
    {!d && !query.isError && <p role="status">Loading the content figures…</p>}
    {d && <>
      <ContentCoverage d={d} />
      <ContentWork d={d} />
      <QuestionPerformance />
      <section aria-labelledby="ct-missing" className="card space-y-2 p-4"><h3 id="ct-missing" className="text-lg">Not collected yet</h3>
        <p className="text-sm text-muted">These cannot be shown because the app does not record them.</p>
        <ul className="space-y-1.5 text-sm">{d.notCollected.map((n) => <li key={n.key}><span className="font-semibold">{n.label}.</span> <span className="text-muted">{n.needs}</span></li>)}</ul></section>
    </>}
  </div>;
}
