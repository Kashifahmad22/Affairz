import { useQuery } from '@tanstack/react-query';
import { PyqCard, PyqChips } from '../PyqCard';
import { getJson } from '../../lib/api';

type Similar = { reason: string; question: { id: string; questionEn: string; format?: string; paper: { year: number; paperName: string } } };

/** Past questions with the same kind and subject as this article, found from the saved tags. */
export function SimilarPyqs({ articleId }: { articleId: string }) {
  const query = useQuery({ queryKey: ['similar-pyqs', articleId], queryFn: () => getJson<Similar[]>(`/news/${articleId}/similar-pyqs`) });
  if (!query.data?.length) return null;
  return <section><h2 className="text-2xl">Past questions like this</h2><p className="text-sm text-faint">See how UPPCS has asked similar current affairs before.</p><div className="mt-4 space-y-3">{query.data.map(({ reason, question }) => <PyqCard key={question.id} id={question.id} variant="related" paperLine={<>{question.paper.year} · {question.paper.paperName}</>} chips={<PyqChips reason={reason} format={question.format} />} text={question.questionEn} />)}</div></section>;
}
