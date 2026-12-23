import { useQuery } from '@tanstack/react-query';
import { apiRequest } from '../../lib/api';
import { Alert } from '../../ui/Alert';
import { Button } from '../../ui/Button';
import { whenText } from './auditModel';
import { freshnessNeedsAttention, freshnessText } from './editionModel';
import { changeText, databaseText, editionText, importText, migrationsText, type SystemStatusData } from './systemModel';

/** How the system is right now. It keeps no history and makes no claim about uptime or errors: the app does not record them. */
export function SystemStatus() {
  const query = useQuery({ queryKey: ['admin-system'], queryFn: () => apiRequest<SystemStatusData>('/admin/system'), staleTime: 0, retry: 1 });
  const d = query.data?.data;
  const rows: [string, string, boolean?][] = d ? [
    ['Database', databaseText(d.database), !d.database.ok], ['Migrations', migrationsText(d.migrations)], ['Version', d.version ?? 'Not provided by the host'],
    ['Latest import', importText(d.lastImport)], ['Latest daily edition', editionText(d.lastEdition)],
    ...d.editionFreshness.map((f): [string, string, boolean] => [`${f.paper}: today's edition`, freshnessText(f), freshnessNeedsAttention(f)]),
    ['Latest recorded admin change', changeText(d.lastAdminChange)],
  ] : [];
  return <section aria-labelledby="system-h" className="space-y-4">
    <div><h2 id="system-h" className="text-2xl">System</h2>
      <p className="text-sm text-muted">This shows how things are right now. It does not keep a history, and it does not measure uptime or errors, because the app does not record them.</p></div>
    {query.isError && <Alert tone="danger" title="Could not check the system"><Button variant="secondary" onClick={() => void query.refetch()}>Try again</Button></Alert>}
    {!d && !query.isError && <p role="status">Checking the system…</p>}
    {d && <>
      <ul aria-label="System status" className="card divide-y divide-edge">{rows.map(([label, value, bad]) => <li key={label} className="flex flex-col gap-0.5 px-4 py-3 sm:flex-row sm:justify-between sm:gap-6">
        <span className="text-sm text-muted">{label}</span><span className={`text-sm font-medium sm:text-right ${bad ? 'text-bad' : ''}`}>{value}</span></li>)}</ul>
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="secondary" onClick={() => void query.refetch()} disabled={query.isFetching}>{query.isFetching ? 'Checking…' : 'Check again'}</Button>
        <p className="text-sm text-muted" role="status">Checked {whenText(d.asOf)}.</p>
        <a className="min-h-11 py-2 text-sm text-pen underline" href="https://dashboard.render.com" target="_blank" rel="noreferrer noopener">Open the hosting dashboard</a>
      </div>
    </>}
  </section>;
}
