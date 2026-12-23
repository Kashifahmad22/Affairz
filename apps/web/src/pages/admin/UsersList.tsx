import * as React from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { apiRequest } from '../../lib/api';
import { isAdminLevel } from '../../lib/roles';
import { Button } from '../../ui/Button';
import { answerCount, dayText, searchTooShort, usersPath, type RoleFilter, type UsersPage } from './usersModel';

/** Accounts newest first, 50 at a time. E-mail stays masked in the list, searched or not; the full address is shown only for the selected account. */
export function UsersList({ selected, onSelect }: { selected: string; onSelect: (id: string) => void }) {
  const [q, setQ] = React.useState('');
  const [role, setRole] = React.useState<RoleFilter>('');
  const [never, setNever] = React.useState(false);
  const [onlyDisabled, setOnlyDisabled] = React.useState(false);
  const term = q.trim();
  const tooShort = searchTooShort(term);
  const filters = { term, role, neverAnswered: never, disabled: onlyDisabled };
  const query = useInfiniteQuery({
    queryKey: ['admin-users', term, role, never, onlyDisabled], initialPageParam: '', enabled: !tooShort,
    queryFn: ({ pageParam }) => apiRequest<UsersPage['data']>(usersPath(filters, pageParam)) as unknown as Promise<UsersPage>,
    getNextPageParam: (last) => last.meta?.nextCursor ?? undefined, staleTime: 30_000,
  });
  const rows = tooShort ? [] : query.data?.pages.flatMap((page) => page.data) ?? [];
  const total = query.data?.pages[0]?.meta?.total;
  return <div className="space-y-3">
    <label className="block"><span className="text-sm font-medium">Find by name or email</span><input type="search" value={q} onChange={(event) => setQ(event.target.value)} className="field field-full mt-1" placeholder="Name or email" aria-describedby="users-hint" /></label>
    <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
      <label className="block"><span className="text-sm font-medium">Show</span>
        <select value={role} onChange={(event) => setRole(event.target.value as RoleFilter)} className="field mt-1 block">
          <option value="">Everyone</option><option value="STUDENT">Students</option><option value="ADMIN">Admins</option>
        </select></label>
      <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={never} onChange={(event) => setNever(event.target.checked)} /> Never answered a question</label>
      <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={onlyDisabled} onChange={(event) => setOnlyDisabled(event.target.checked)} /> Disabled accounts only</label>
    </div>
    <p id="users-hint" className="text-sm text-muted">{tooShort ? 'Type at least 3 characters to search.' : 'E-mail addresses are masked here. Select an account to see its address.'}</p>
    {query.isError && !tooShort && <p role="alert" className="rounded-xl bg-bad-soft p-3 text-sm text-bad">Could not load accounts.</p>}
    {query.isSuccess && !tooShort && rows.length === 0 && <p className="card p-4">No accounts match.</p>}
    {query.isSuccess && !tooShort && total !== undefined && rows.length > 0 && <p className="text-sm text-muted" role="status">Showing {rows.length} of {total} {total === 1 ? 'account' : 'accounts'}, newest first.</p>}
    <ul className="max-h-72 space-y-2 overflow-y-auto pr-1 lg:max-h-[70vh]" aria-label="Accounts">{rows.map((row) => <li key={row.id}>
      <button type="button" onClick={() => onSelect(row.id)} aria-pressed={selected === row.id} className={`block min-h-11 w-full rounded-control border p-3 text-left ${selected === row.id ? 'border-pen bg-surface' : 'border-edge bg-surface/60'}`}>
        <span className="block font-medium">{row.name}</span><span className="block break-all text-sm text-muted">{row.email}</span>
        <span className="text-sm text-muted">{answerCount(row)} {answerCount(row) === 1 ? 'answer' : 'answers'} · last answered {dayText(row.lastAnsweredAt)} · joined {dayText(row.createdAt)}{isAdminLevel(row.role) ? ' · admin' : ''}</span>
        {row.disabled && <span className="ml-2 inline-block rounded-full bg-bad-soft px-2 py-0.5 text-xs font-semibold text-bad">Disabled</span>}
      </button></li>)}</ul>
    {!tooShort && query.hasNextPage && <Button variant="secondary" onClick={() => void query.fetchNextPage()} disabled={query.isFetchingNextPage}>{query.isFetchingNextPage ? 'Loading…' : 'Show more'}</Button>}
  </div>;
}
