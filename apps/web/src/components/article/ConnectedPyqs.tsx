import { useQuery } from '@tanstack/react-query';
import { PyqCard, PyqChips } from '../PyqCard';
import { getJson } from '../../lib/api';
import { mergeConnected, sectionDomId, type Connected, type Similar } from '../../lib/articleView';
import type { Mapping } from './types';

/** The article's connected past questions: editor-mapped ones first, then those found from the saved tags. */
export function useConnectedPyqs(articleId: string | undefined, mappings: Mapping[]): Connected[] {
  const query = useQuery({ queryKey: ['similar-pyqs', articleId], queryFn: () => getJson<Similar[]>(`/news/${articleId}/similar-pyqs`), enabled: Boolean(articleId) });
  return mergeConnected(mappings, query.data ?? []);
}

export function ConnectedPyqs({ items }: { items: Connected[] }) {
  if (!items.length) return null;
  return <section id={sectionDomId('pyqs')} aria-labelledby="pyqs-heading" className="scroll-mt-28"><h2 id="pyqs-heading" tabIndex={-1} className="text-2xl">Connected PYQs</h2><p className="text-sm text-faint">See how UPPCS has asked about this kind of news before.</p><div className="mt-4 space-y-3">{items.map((item) => <PyqCard key={item.id} id={item.id} variant="related" paperLine={<>{item.paper.year} · {item.paper.paperName}</>} detail={item.note ? <p className="mt-2 text-sm text-faint">Editor's note: {item.note}</p> : undefined} chips={<PyqChips reason={item.reason} format={item.format} />} text={item.text} />)}</div></section>;
}
