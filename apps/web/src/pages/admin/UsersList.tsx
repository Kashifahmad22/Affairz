import * as React from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { apiRequest } from '../../lib/api';
import { Button } from '../../ui/Button';
import { answerCount, dayText, type UsersPage } from './usersModel';

/** Accounts newest first, 50 at a time. E-mail is masked until the admin searches, so addresses are not read out of a list. */
export function UsersList({ selected, onSelect }: { selected: string; onSelect: (id: string) => void }) {
  const [q, setQ] = React.useState('');
  const term = q.trim();
  const query = useInfiniteQuery({
    queryKey: ['admin-users', term], initialPageParam: '',
    queryFn: ({ pageParam }) => apiRequest<UsersPage['data']>(`/admin/users?q=${encodeURIComponent(term)}${pageParam ? `&cursor=${encodeURIComponent(pageParam)}` : ''}`) as unknown as Promise<UsersPage>,
    getNextPageParam: (last) => last.meta?.nextCursor ?? undefined, staleTime: 30_000,
  });
  const rows = query.data?.pages.flatMap((page) => page.data) ?? [];
  const total = query.data?.pages[0]?.meta?.total;
  return <div className="space-y-3">
    <label className="block"><span className="text-sm font-medium">Find by name or email</span><input type="search" value={q} onChange={(event) => setQ(event.target.value)} className="field field-full mt-1" placeholder="Name or email" /></label>
    {query.isError && <p role="alert" className="rounded-xl bg-bad-soft p-3 text-sm text-bad">Could not load accounts.</p>}
    {query.isSuccess && rows.length === 0 && <p className="card p-4">No accounts match.</p>}
    {query.isSuccess && total !== undefined && rows.length > 0 && <p className="text-sm text-muted" role="status">Showing {rows.length} of {total} {total === 1 ? 'account' : 'accounts'}, newest first.{term ? '' : ' Email addresses are hidden until you search.'}</p>}
    <ul className="max-h-72 space-y-2 overflow-y-auto pr-1 lg:max-h-[70vh]" aria-label="Accounts">{rows.map((row) => <li key={row.id}>
      <button type="button" onClick={() => onSelect(row.id)} aria-pressed={selected === row.id} className={`block min-h-11 w-full rounded-control border p-3 text-left ${selected === row.id ? 'border-pen bg-surface' : 'border-edge bg-surface/60'}`}>
        <span className="block font-medium">{row.name}</span><span className="block break-all text-sm text-muted">{row.email}</span>
        <span className="text-sm text-muted">{answerCount(row)} answers · last answered {dayText(row.lastAnsweredAt)} · joined {dayText(row.createdAt)}{row.role === 'ADMIN' ? ' · admin' : ''}</span>
      </button></li>)}</ul>
    {query.hasNextPage && <Button variant="secondary" onClick={() => void query.fetchNextPage()} disabled={query.isFetchingNextPage}>{query.isFetchingNextPage ? 'Loading…' : 'Show more'}</Button>}
  </div>;
}
