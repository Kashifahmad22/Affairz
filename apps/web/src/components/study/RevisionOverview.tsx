import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { getJson } from '../../lib/api';
import { useSignedIn } from '../../lib/session';
import { useBookmarks } from '../../lib/useBookmarks';
import { loadSavedFacts } from '../../lib/savedFacts';
import { loadCleared, mistakesQuery, visibleMistakes, type MistakePage } from '../../lib/mistakes';

const noFilters = { kind: '', outcome: '', subjectId: '' } as const;
const tile = 'card flex min-h-[44px] flex-col justify-center p-4 hover:border-pen';
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * A short strip above the Study tabs: what is waiting to be revised. A count appears only when it came from a request that succeeded or from
 * this device's own store; nothing is estimated. Hidden for a visitor. `tab` only tells it to re-read the device stores after the student moves around.
 */
export function RevisionOverview({ tab }: { tab: string }) {
  const signedIn = useSignedIn();
  const mistakes = useQuery({ queryKey: ['mistakes-overview'], enabled: signedIn, retry: false, queryFn: () => getJson<MistakePage>(`/practice/mistakes?${mistakesQuery(noFilters)}`) });
  const bookmarks = useBookmarks(signedIn);
  const facts = useMemo(() => (tab ? loadSavedFacts().length : 0), [tab]);
  const open = useMemo(() => {
    if (!mistakes.data) return null;
    // One page holds them all: apply what was cleared on this device. With more pages the exact figure is unknown, so the server total is shown.
    return mistakes.data.nextCursor ? mistakes.data.total : visibleMistakes(mistakes.data.items, loadCleared()).length;
  }, [mistakes.data, tab]);
  if (!signedIn) return null;
  const savedCount = bookmarks.query.isSuccess ? bookmarks.news.length + bookmarks.pyqs.length : null;
  return <section aria-label="Your revision" className="grid grid-cols-1 gap-3 sm:grid-cols-3">
    {open !== null && <Link to="/study?tab=mistakes" className={tile}><span className="text-2xl font-semibold">{open}</span>{" "}<span className="text-sm text-muted">{open === 1 ? 'mistake to revise' : 'mistakes to revise'}</span></Link>}
    {savedCount !== null && <Link to="/study?tab=saved" className={tile}><span className="text-2xl font-semibold">{savedCount}</span>{" "}<span className="text-sm text-muted">{plural(bookmarks.news.length, 'saved article', 'saved articles')}, {plural(bookmarks.pyqs.length, 'saved question', 'saved questions')}</span></Link>}
    <Link to="/study" className={tile}><span className="text-2xl font-semibold">{facts}</span>{" "}<span className="text-sm text-muted">{facts === 1 ? 'fact in revision' : 'facts in revision'}</span></Link>
  </section>;
}
