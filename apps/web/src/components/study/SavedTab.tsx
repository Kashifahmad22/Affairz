import * as React from 'react';
import { Link } from 'react-router-dom';
import { useSignedIn } from '../../lib/session';
import { useBookmarks, type BookmarkType } from '../../lib/useBookmarks';
import { formatQuestion } from '../../lib/questionText';
import { SkeletonList } from '../Skeleton';

const remove = 'btn-ghost min-h-[44px] shrink-0';
const row = 'card flex items-center justify-between gap-3 p-4';

/** Articles and past questions the student saved, newest first, each with a Remove button that names what it removes. */
export function SavedTab() {
  const signedIn = useSignedIn();
  const bookmarks = useBookmarks(signedIn);
  const [message, setMessage] = React.useState('');
  const headings = { news: React.useRef<HTMLHeadingElement>(null), pyq: React.useRef<HTMLHeadingElement>(null) };
  const take = (type: BookmarkType, id: string, name: string) => bookmarks.unsave.mutate({ type, id }, { onSuccess: () => { setMessage(`Removed from saved: ${name}`); headings[type].current?.focus(); } });
  if (!signedIn) return <div className="card space-y-3 p-6"><p>Sign in to see the articles and questions you saved.</p><div className="flex flex-col gap-2 sm:flex-row"><Link to="/login?next=/study%3Ftab%3Dsaved" className="btn-primary">Sign in</Link><Link to="/signup?next=/study%3Ftab%3Dsaved" className="btn-ghost">Create account</Link></div></div>;
  if (bookmarks.query.isLoading) return <SkeletonList rows={3} label="Loading your saved items" />;
  if (bookmarks.query.isError) return <div role="alert" className="space-y-3 rounded-2xl bg-bad-soft p-4 text-bad"><p>Could not load your saved items. Please try again.</p><button type="button" onClick={() => void bookmarks.query.refetch()} className="btn-ghost min-h-[44px]">Try again</button></div>;
  const { news, pyqs } = bookmarks;
  if (!news.length && !pyqs.length) return <><p role="status" className="sr-only">{message}</p><div className="rounded-2xl border border-dashed border-line bg-surface p-8 text-faint"><p>Nothing saved yet. Use Save on an article or a question.</p></div></>;
  return <div className="space-y-6">
    <p role="status" className="sr-only">{message}</p>
    {bookmarks.unsave.isError && <p role="alert" className="rounded-2xl bg-bad-soft p-4 text-bad">Could not remove it. Please try again.</p>}
    <section aria-labelledby="saved-articles"><h2 id="saved-articles" ref={headings.news} tabIndex={-1} className="text-lg outline-none">Saved articles ({news.length})</h2>
      {news.length === 0 ? <p className="mt-3 text-muted">No saved articles.</p> : <ul className="mt-3 space-y-2">{news.map(({ currentAffair }) => <li key={currentAffair.id} className={row}><Link to={`/news/${currentAffair.id}`} className="min-w-0">{currentAffair.headlineEn}</Link><button type="button" disabled={bookmarks.unsave.isPending} onClick={() => take('news', currentAffair.id, currentAffair.headlineEn)} aria-label={`Remove saved article: ${currentAffair.headlineEn}`} className={remove}>Remove</button></li>)}</ul>}</section>
    <section aria-labelledby="saved-pyqs"><h2 id="saved-pyqs" ref={headings.pyq} tabIndex={-1} className="text-lg outline-none">Saved questions ({pyqs.length})</h2>
      {pyqs.length === 0 ? <p className="mt-3 text-muted">No saved questions.</p> : <ul className="mt-3 space-y-2">{pyqs.map(({ pyqQuestion }) => <li key={pyqQuestion.id} className={row}><Link to={`/pyqs/${pyqQuestion.id}`} className="line-clamp-2 min-w-0 whitespace-pre-line">{formatQuestion(pyqQuestion.questionEn)}</Link><button type="button" disabled={bookmarks.unsave.isPending} onClick={() => take('pyq', pyqQuestion.id, pyqQuestion.questionEn.slice(0, 60))} aria-label={`Remove saved question: ${pyqQuestion.questionEn.slice(0, 60)}`} className={remove}>Remove</button></li>)}</ul>}</section>
  </div>;
}
