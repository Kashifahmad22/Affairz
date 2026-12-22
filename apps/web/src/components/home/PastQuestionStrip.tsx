import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { translations, type Language } from '../../i18n';
import { getJson } from '../../lib/api';
import { PyqCard, PyqChips } from '../PyqCard';

type Pyq = { id: string; questionEn: string; currentAffairsLevel?: number | null; currentAffairsType?: string | null; format?: string; paper: { year: number; paperName: string } };

/** Three past questions that were based on current affairs, as links to the full question. */
export function PastQuestionStrip({ language }: { language: Language }) {
  const t = translations[language];
  const pyqs = useQuery({ queryKey: ['dashboard-ca-pyqs'], queryFn: () => getJson<Pyq[]>('/pyqs?page=1&pageSize=3&currentAffairs=true') });
  return <section><div className="mb-4 flex items-end justify-between"><h2 className="text-2xl">Past questions on current affairs</h2><Link to="/pyqs?currentAffairs=true" className="text-sm text-pen">Browse all</Link></div>{pyqs.data?.length === 0 && <div className="rounded-2xl border border-dashed border-line bg-surface p-8 text-center text-faint">{t.empty}</div>}<div className="space-y-3">{pyqs.data?.map((item) => <PyqCard key={item.id} id={item.id} variant="strip" paperLine={<>{item.paper.year} · {item.paper.paperName}</>} chips={<PyqChips format={item.format} level={item.currentAffairsLevel} type={item.currentAffairsType} />} text={item.questionEn} />)}</div></section>;
}
