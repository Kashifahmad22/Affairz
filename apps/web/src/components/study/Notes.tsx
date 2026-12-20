import { Link } from 'react-router-dom';
import { SkeletonList } from '../Skeleton';
import { groupBySubject } from '../../lib/study';
import { useArticles } from './useStudyArticles';

export function Notes({ subjectId, month }: { subjectId: string; month: string }) {
  const query = useArticles(subjectId, month);
  if (query.isLoading) return <SkeletonList rows={3} />;
  if (query.isError) return <p role="alert" className="rounded-2xl bg-bad-soft p-4 text-bad">Could not load notes. Please try again.</p>;
  const groups = groupBySubject(query.data ?? []);
  if (!groups.length) return <p className="rounded-2xl border border-dashed border-line bg-surface p-8 text-faint">Notes appear once current affairs are published.</p>;
  return <div className="space-y-6"><button onClick={() => window.print()} className="btn-ghost w-full sm:w-auto print:hidden">Print or save as PDF</button>
    {groups.map((group) => <section key={group.subject} className="card p-6"><h2 className="text-2xl">{group.subject}</h2><div className="mt-4 space-y-5">{group.articles.map((article) => { const list = Array.isArray(article.importantFacts) ? (article.importantFacts as unknown[]).filter((f): f is string => typeof f === 'string') : []; return <article key={article.id}><h3 className="font-semibold"><Link to={`/news/${article.id}`}>{article.headlineEn}</Link></h3><p className="mt-1 text-ink">{article.summaryEn}</p>{list.length > 0 && <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-ink">{list.map((fact) => <li key={fact}>{fact}</li>)}</ul>}</article>; })}</div></section>)}
  </div>;
}
