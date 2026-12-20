import { SoundToggle } from '../components/SoundToggle';
import { ThemeSetting } from '../components/ThemeSetting';
import { SkeletonList } from '../components/Skeleton';
import { Link } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { apiRequest } from '../lib/api';
import { ActivityGrid } from '../components/ActivityGrid';
import { Flame } from '../components/Flame';
import { formatMarks, isSignedIn, useProgress, type Progress } from '../lib/progress';
import { formatQuestion } from '../lib/questionText';
import { useMe, useSession, useSignedIn } from '../lib/session';

type BookmarkResult = { news: { currentAffair: { id: string; headlineEn: string } }[]; pyqs: { pyqQuestion: { id: string; questionEn: string } }[] };

function Tile({ label, value, tone }: { label: string; value: string | number; tone?: 'ok' | 'bad' | 'pen' }) {
  return <div className="card p-4"><p className="text-sm text-slate-600">{label}</p><p className={`mt-1 font-display text-2xl font-bold ${tone === 'ok' ? 'text-ok' : tone === 'bad' ? 'text-bad' : 'text-ink'}`}>{value}</p></div>;
}

function Dashboard({ progress }: { progress: Progress }) {
  const { totals, pyq, practice, streak } = progress;
  const answered = totals.correct + totals.wrong;
  return <div className="space-y-6">
    <div className="card flex flex-wrap items-center gap-5 p-5">
      <span className="grid h-16 w-16 flex-none place-items-center rounded-full bg-mark-soft"><Flame lit={streak.studiedToday || streak.current > 0} size={36} /></span>
      <div><p className="font-display text-3xl font-bold">{streak.current}-day streak</p><p className="text-slate-600">{streak.studiedToday ? 'You have answered questions today.' : streak.current > 0 ? 'Answer a question today to keep it going.' : 'Answer a question to start a streak.'} Best: {streak.best} {streak.best === 1 ? 'day' : 'days'}.</p></div>
      <Link to="/pyqs/solve" className="btn-primary ml-auto w-full sm:w-auto">Solve questions</Link>
    </div>
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
      <Tile label="PYQ marks" value={formatMarks(pyq.points)} tone="pen" />
      <Tile label="Practice points" value={practice.points} tone="pen" />
      <Tile label="Questions solved" value={answered} />
      <Tile label="Accuracy" value={`${totals.accuracy}%`} />
      <Tile label="Correct" value={totals.correct} tone="ok" />
      <Tile label="Wrong" value={totals.wrong} tone="bad" />
      <Tile label="Skipped" value={totals.skipped} />
      <Tile label="Unmarked" value={totals.unscored} />
    </div>
    <p className="-mt-4 text-sm text-slate-600">Each question counts once per mode, the first time you answer it{progress.repeats ? `. ${progress.repeats} repeat ${progress.repeats === 1 ? 'answer is' : 'answers are'} kept in your history and the activity grid but add no marks.` : '.'} Marks follow each paper's own scheme.</p>
    <section className="card space-y-3 p-5"><h2>Activity</h2><ActivityGrid days={progress.days} today={progress.today} /></section>
    <div className="grid gap-6 md:grid-cols-2">
      <section className="card p-5"><h2>By mode</h2><div className="mt-3 divide-y divide-line">{([['PYQ mode (exam marking)', pyq, formatMarks(pyq.points) + ' marks'], ['Practice mode (1 point for right)', practice, practice.points + ' points']] as const).map(([label, tally, score]) => <div key={label} className="py-3"><div className="flex items-baseline justify-between gap-3"><p className="font-medium">{label}</p><p className="font-semibold">{score}</p></div><p className="text-sm text-slate-600">{tally.attempted} attempted · {tally.correct} right · {tally.wrong} wrong · {tally.skipped} skipped · {tally.accuracy}% accuracy</p></div>)}</div></section>
      <section className="card p-5"><h2>By subject</h2>{progress.bySubject.length === 0 ? <p className="mt-3 text-slate-600">Subject results appear after your first answers.</p> : <div className="mt-3 space-y-3">{progress.bySubject.map((row) => <div key={row.subject}><div className="flex items-baseline justify-between gap-3"><span className="font-medium">{row.subject}</span><span className="text-sm text-slate-600">{row.correct} of {row.correct + row.wrong} right · {row.skipped} skipped</span></div><div className="mt-1 h-2 rounded-full bg-paper"><div className="h-2 rounded-full bg-pen" style={{ width: `${row.accuracy}%` }} /></div></div>)}</div>}</section>
    </div>
    <section className="card p-5"><h2>Recent answers</h2>{progress.recent.length === 0 ? <p className="mt-3 text-slate-600">Nothing yet. <Link to="/pyqs/solve" className="font-medium text-pen underline">Solve your first question.</Link></p> : <ul className="mt-3 divide-y divide-line">{progress.recent.map((row) => <li key={row.id} className="flex items-start gap-3 py-3"><span className={`mt-0.5 grid h-6 w-6 flex-none place-items-center rounded-full text-xs font-bold text-on-accent ${row.outcome === 'correct' ? 'bg-ok' : row.outcome === 'wrong' ? 'bg-bad' : 'bg-slate-400'}`} aria-label={row.outcome}>{row.outcome === 'correct' ? '✓' : row.outcome === 'wrong' ? '✕' : '–'}</span><Link to={row.question.kind === 'CA' && row.question.articleId ? `/news/${row.question.articleId}` : `/pyqs/${row.question.id.replace(/^ca:/, '')}`} className="min-w-0 flex-1"><span className="line-clamp-2 whitespace-pre-line">{formatQuestion(row.question.text)}</span><span className="text-sm text-slate-600">{row.question.kind === 'CA' ? 'Current affairs' : row.question.year} · {row.mode === 'PYQ' ? 'PYQ mode' : 'Practice'} · {row.counted === false ? 'repeat, no marks' : row.outcome === 'skipped' ? 'skipped' : row.mode === 'PYQ' ? `${formatMarks(row.points)} marks` : `${row.points} ${row.points === 1 ? 'point' : 'points'}`}</span></Link></li>)}</ul>}</section>
  </div>;
}

export function Profile() {
  const authenticated = useSignedIn();
  const progress = useProgress();
  const me = useMe();
  const session = useSession();
  const query = useQuery({ queryKey: ['bookmarks'], queryFn: () => apiRequest<BookmarkResult>('/bookmarks'), enabled: authenticated, retry: false });
  const remove = useMutation({ mutationFn: ({ type, id }: { type: string; id: string }) => apiRequest('/bookmarks/' + type + '/' + id, { method: 'DELETE' }), onSuccess: () => query.refetch() });
  if (!authenticated || query.isError) return <section className="space-y-6"><div><h1>Profile</h1></div><div className="card space-y-3 p-6"><p>Create an account or sign in to see your score, streak and saved items.</p><div className="flex flex-col gap-2 sm:flex-row"><Link to="/login?next=/profile" className="btn-primary">Sign in</Link><Link to="/signup?next=/profile" className="btn-ghost">Create account</Link></div></div><section className="card flex flex-wrap items-center justify-between gap-3 p-4"><div><h2 className="text-lg">Sound</h2><p className="text-sm text-slate-600">A short chime when your answer is right.</p></div><SoundToggle /></section><ThemeSetting /></section>;
  return <section className="space-y-8">
    <div className="flex flex-wrap items-end justify-between gap-3"><div><h1>{me.data ? me.data.name : 'Profile'}</h1>{me.data && <p className="text-sm text-slate-600">{me.data.email}</p>}</div><button type="button" onClick={session.end} className="btn-ghost">Sign out</button></div>
    {progress.isLoading && <SkeletonList rows={3} label="Loading your progress" />}
    {progress.isError && <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-700">Could not load your progress. Reload the page to try again.</p>}
    {progress.data && <Dashboard progress={progress.data} />}
    <section className="card flex flex-wrap items-center justify-between gap-3 p-4"><div><h2 className="text-lg">Sound</h2><p className="text-sm text-slate-600">A short chime when your answer is right.</p></div><SoundToggle /></section><ThemeSetting />
    <section><h2>Saved articles</h2><div className="mt-3 space-y-2">{query.data?.data.news.length === 0 && <p className="text-slate-600">Nothing saved yet.</p>}{query.data?.data.news.map((item) => <div className="card flex items-center justify-between gap-3 p-4" key={item.currentAffair.id}><Link to={`/news/${item.currentAffair.id}`} className="min-w-0">{item.currentAffair.headlineEn}</Link><button onClick={() => remove.mutate({ type: 'news', id: item.currentAffair.id })} className="min-h-[44px] flex-none px-2 text-sm font-medium text-pen">Remove</button></div>)}</div></section>
    <section><h2>Saved PYQs</h2><div className="mt-3 space-y-2">{query.data?.data.pyqs.length === 0 && <p className="text-slate-600">Nothing saved yet.</p>}{query.data?.data.pyqs.map((item) => <div className="card flex items-center justify-between gap-3 p-4" key={item.pyqQuestion.id}><Link to={`/pyqs/${item.pyqQuestion.id}`} className="line-clamp-2 min-w-0 whitespace-pre-line">{formatQuestion(item.pyqQuestion.questionEn)}</Link><button onClick={() => remove.mutate({ type: 'pyq', id: item.pyqQuestion.id })} className="min-h-[44px] flex-none px-2 text-sm font-medium text-pen">Remove</button></div>)}</div></section>
  </section>;
}
