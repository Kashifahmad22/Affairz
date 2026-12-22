import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { getJson } from '../../lib/api';
import { loadCleared, mistakesQuery, openMistakeCount, type MistakePage } from '../../lib/mistakes';
import { practiceSubjectPath, weakestSubject } from '../../lib/nextAction';
import type { Progress } from '../../lib/progress';

const noFilters = { kind: '', outcome: '', subjectId: '' } as const;
const link = 'inline-flex min-h-[44px] items-center text-pen underline';

/**
 * Up to two next steps, each from a rule that already exists: the weakest subject (the same rule and link as Today's suggestion) and the
 * open mistakes (the same count as the revision strip). A line appears only when its data loaded; nothing is shown when neither applies.
 */
export function NextStep({ bySubject }: { bySubject: Progress['bySubject'] }) {
  const subjects = useQuery({ queryKey: ['catalog-subjects'], queryFn: () => getJson<{ id: string; nameEn: string }[]>('/catalog/subjects'), staleTime: 300000 });
  const mistakes = useQuery({ queryKey: ['mistakes-overview'], retry: false, queryFn: () => getJson<MistakePage>(`/practice/mistakes?${mistakesQuery(noFilters)}`) });
  const weak = weakestSubject(bySubject);
  const open = mistakes.data ? openMistakeCount(mistakes.data, loadCleared()) : 0;
  if (!weak && !open) return null;
  return <section aria-labelledby="progress-next" className="card space-y-1 p-5">
    <h2 id="progress-next" className="text-lg font-semibold">Next</h2>
    {weak && <p>{weak.subject} is your weakest subject ({weak.correct} of {weak.correct + weak.wrong} scored answers right). <Link to={practiceSubjectPath(subjects.data, weak.subject)} className={link}>Practise {weak.subject}</Link></p>}
    {open > 0 && <p>{open} {open === 1 ? 'mistake' : 'mistakes'} to revise. <Link to="/study?tab=mistakes" className={link}>Revise mistakes</Link></p>}
  </section>;
}
