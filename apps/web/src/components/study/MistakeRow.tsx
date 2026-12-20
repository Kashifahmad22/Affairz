import { Link } from 'react-router-dom';
import { oneLine } from '../../lib/questionText';
import type { MistakeItem } from '../../lib/mistakes';

const when = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

/** One open mistake: the question, how it went wrong, and where it came from. The right answer is never shown here. */
export function MistakeRow({ item }: { item: MistakeItem }) {
  const { question } = item;
  const times = item.wrongCount === 1 ? 'once' : `${item.wrongCount} times`;
  return <li className="card space-y-2 p-4">
    <p className="font-medium">{oneLine(question.questionEn)}</p>
    <p className="text-sm text-muted">
      {item.kind === 'PYQ' ? 'Past question' : 'Current affairs'}
      {question.subject ? `, ${question.subject}` : ''}
      {' · '}{item.outcome === 'skipped' ? 'Skipped' : 'Answered wrong'} on {when(item.lastAttemptAt)}
      {item.wrongCount > 0 ? ` · wrong ${times} in ${item.attemptCount} ${item.attemptCount === 1 ? 'try' : 'tries'}` : ''}
    </p>
    {question.article && <Link to={`/news/${question.article.id}`} className="inline-flex min-h-[44px] items-center text-sm text-pen underline">Read the article: {question.article.headlineEn}</Link>}
  </li>;
}
