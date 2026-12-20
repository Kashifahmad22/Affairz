import { Link } from 'react-router-dom';
import { formatQuestion } from '../../lib/questionText';
import type { Mapping } from './types';

/** Past questions an editor linked to this article. */
export function MappedPyqs({ mappings }: { mappings: Mapping[] }) {
  return <section><h2 className="text-2xl">Related PYQs</h2><div className="mt-4 space-y-3">{mappings.length ? mappings.map((mapping) => <Link to={`/pyqs/${mapping.pyqQuestion.id}`} key={mapping.pyqQuestion.id} className="block card p-5"><p className="text-sm text-pen">{mapping.pyqQuestion.paper.year} · {mapping.pyqQuestion.paper.paperName}</p><p className="mt-2 line-clamp-3 whitespace-pre-line font-medium">{formatQuestion(mapping.pyqQuestion.questionEn)}</p>{mapping.relevanceNote && <p className="mt-2 text-sm text-faint">Why it matters: {mapping.relevanceNote}</p>}</Link>) : <p className="rounded-xl border border-dashed p-5 text-faint">No verified related PYQs yet.</p>}</div></section>;
}
