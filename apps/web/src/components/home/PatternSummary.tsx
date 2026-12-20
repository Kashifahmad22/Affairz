import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { getJson } from '../../lib/api';
import { formatLabels, labelFor, share, typeLabels } from '../../lib/patternLabels';

type Profile = { questions: number; currentAffairs: number; byType: Record<string, number>; byFormat: Record<string, number> };
const top = (counts: Record<string, number>, n: number) => Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, n);

/** How much of the past papers was current affairs, and the three kinds and styles asked most. Hidden when there are no past questions. */
export function PatternSummary() {
  const pattern = useQuery({ queryKey: ['pattern-profile'], queryFn: () => getJson<Profile>('/pyqs/pattern') });
  const profile = pattern.data;
  return profile && profile.questions > 0 ? <section className="card p-6"><div className="flex items-end justify-between"><h2 className="text-2xl">How current affairs is asked</h2><Link to="/patterns" className="text-sm text-pen">See the full pattern</Link></div><p className="mt-2 text-muted"><strong className="text-pen">{share(profile.currentAffairs, profile.questions)}%</strong> of past UPPCS Prelims GS-I questions were current affairs. Most often they ask about:</p><div className="mt-3 flex flex-wrap gap-2 text-sm">{top(profile.byType, 3).map(([key, count]) => <Link key={key} to={`/pyqs?currentAffairs=true&caType=${key}`} className="rounded-full bg-mark-soft px-3 py-1">{labelFor(typeLabels, key)} · {share(count, profile.currentAffairs)}%</Link>)}</div><p className="mt-4 text-sm text-faint">In these styles:</p><div className="mt-2 flex flex-wrap gap-2 text-sm">{top(profile.byFormat, 3).map(([key, count]) => <Link key={key} to={`/pyqs?currentAffairs=true&format=${key}`} className="rounded-full bg-chip px-3 py-1">{labelFor(formatLabels, key)} · {share(count, profile.currentAffairs)}%</Link>)}</div></section> : null;
}
