import * as React from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { apiRequest } from '../../lib/api';
import { Alert } from '../../ui/Alert';
import { Button } from '../../ui/Button';
import { ACTIONS, actionLabel, auditPath, detailsText, whenText, type AuditFilters, type AuditPage } from './auditModel';

const th = 'px-3 py-2 text-left text-sm font-semibold text-muted';
const td = 'px-3 py-2 align-top text-sm';
const none: AuditFilters = { action: '', from: '', to: '', entityId: '' };

/** Who did what and when, newest first. Read-only: nothing here changes the log. Dates are India time. */
export function AuditLog() {
  const [filters, setFilters] = React.useState<AuditFilters>(none);
  const set = (key: keyof AuditFilters) => (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setFilters((current) => ({ ...current, [key]: event.target.value }));
  const query = useInfiniteQuery({
    queryKey: ['admin-audit-log', filters], initialPageParam: '',
    queryFn: ({ pageParam }) => apiRequest<AuditPage['data']>(auditPath(filters, pageParam)) as unknown as Promise<AuditPage>,
    getNextPageParam: (last) => last.meta?.nextCursor ?? undefined, staleTime: 15_000, retry: 1,
  });
  const rows = query.data?.pages.flatMap((page) => page.data) ?? [];
  return <section aria-labelledby="audit-h" className="space-y-4">
    <div><h2 id="audit-h" className="text-2xl">Audit log</h2>
      <p className="text-sm text-muted">Who changed, published, deleted or opened what, newest first. Changes made before this log was added were not recorded. Opening a student's details is recorded too. Times are India time.</p></div>
    <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
      <label className="block"><span className="text-sm font-medium">What happened</span>
        <select value={filters.action} onChange={set('action')} className="field mt-1 block"><option value="">Anything</option>{ACTIONS.map((item) => <option key={item.action} value={item.action}>{item.label}</option>)}</select></label>
      <label className="block"><span className="text-sm font-medium">From</span><input type="date" value={filters.from} onChange={set('from')} className="field mt-1 block" /></label>
      <label className="block"><span className="text-sm font-medium">To</span><input type="date" value={filters.to} onChange={set('to')} className="field mt-1 block" /></label>
      <label className="block"><span className="text-sm font-medium">Item id</span><input value={filters.entityId} onChange={set('entityId')} className="field mt-1 block" placeholder="Part of an id" maxLength={64} /></label>
    </div>
    {query.isError && <Alert tone="danger" title="Could not load the audit log"><Button variant="secondary" onClick={() => void query.refetch()}>Try again</Button></Alert>}
    {query.isPending && <p role="status">Loading the audit log…</p>}
    {query.isSuccess && rows.length === 0 && <p className="card p-4">No recorded changes match.</p>}
    {rows.length > 0 && <>
      <p className="text-sm text-muted" role="status">Showing {rows.length} {rows.length === 1 ? 'entry' : 'entries'}, newest first.</p>
      <div role="region" aria-label="Audit log entries" tabIndex={0} className="card overflow-x-auto">
        <table aria-label="Recorded admin actions" className="w-full min-w-[40rem]">
          <thead><tr><th scope="col" className={th}>When</th><th scope="col" className={th}>Who</th><th scope="col" className={th}>What</th><th scope="col" className={th}>Item</th><th scope="col" className={th}>Details</th></tr></thead>
          <tbody className="divide-y divide-edge">{rows.map((row) => <tr key={row.id}>
            <td className={td}>{whenText(row.at)}</td><td className={td}>{row.actor ? row.actor.name ?? 'Deleted account' : 'Unknown'}</td>
            <td className={td}>{actionLabel(row.action, row.metadata)}</td>
            <td className={td}>{row.entityId ? <><span className="text-muted">{row.entityType} </span><code>{row.entityId.slice(0, 8)}…</code></> : <span className="text-muted">{row.entityType}</span>}</td>
            <td className={`${td} text-muted`}>{detailsText(row.metadata)}</td>
          </tr>)}</tbody>
        </table>
      </div>
    </>}
    {query.hasNextPage && <Button variant="secondary" onClick={() => void query.fetchNextPage()} disabled={query.isFetchingNextPage}>{query.isFetchingNextPage ? 'Loading…' : 'Show more'}</Button>}
  </section>;
}
