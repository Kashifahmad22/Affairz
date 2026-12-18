import * as React from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { apiRequest, getJson } from '../lib/api';
import { PyqAnswer, type Reply } from '../components/PyqAnswer';
import { SoundToggle } from '../components/SoundToggle';
import { BackButton } from '../components/BackButton';
import { Flame } from '../components/Flame';
import { useProgress } from '../lib/progress';
import { formatLabels, labelFor } from '../lib/patternLabels';
import { monthLabel, useMonths, useSubjects } from '../lib/months';
import { Localized, useLanguage } from '../lib/useLanguage';
import { COUNTS, FORMATS, SOURCES, parseSetup, setupQuery, submitCaAnswer, summarize, type SessionQuestion, type SessionResult, type Setup } from '../lib/practiceSession';

type SessionData = { available: { pyq: number; ca: number }; questions: SessionQuestion[] };

/** Practice hub: choose what to practise and how much, answer one question at a time, then see how the set went. */
export function Practice() {
  const [params, setParams] = useSearchParams();
  const setup = parseSetup(params);
  const [session, setSession] = React.useState<{ questions: SessionQuestion[]; setup: Setup } | null>(null);
  const [results, setResults] = React.useState<SessionResult[]>([]);
  const [index, setIndex] = React.useState(0);
  const [starting, setStarting] = React.useState(false);
  const [error, setError] = React.useState('');
  const seen = React.useRef<string[]>([]);

  async function start(next: Setup = setup, avoidSeen = false) {
    setStarting(true); setError('');
    try {
      const data = (await apiRequest<SessionData>(`/practice/session?${setupQuery(next, next.count, avoidSeen ? seen.current : [])}`)).data;
      if (data.questions.length === 0) {
        if (avoidSeen && seen.current.length) { seen.current = []; return start(next, false); }
        setError('No questions match these choices. Try a different subject, month or year.');
        return;
      }
      setSession({ questions: data.questions, setup: next }); setResults([]); setIndex(0);
      seen.current = [...seen.current, ...data.questions.map((q) => (q.kind === 'CA' ? `ca:${q.id}` : q.id))].slice(-290);
      window.scrollTo({ top: 0 });
    } catch { setError('Could not load questions. Check your connection and try again.'); } finally { setStarting(false); }
  }

  if (session) {
    const question = session.questions[index];
    if (!question || index >= session.questions.length) return <Summary results={results} setup={session.setup} onAgain={() => void start(session.setup, true)} onChange={() => setSession(null)} busy={starting} />;
    return <Player key={question.id} questions={session.questions} index={index} results={results}
      onResult={(result) => setResults((current) => [...current, result])}
      onNext={() => setIndex(index + 1)} onExit={() => (results.length ? setIndex(session.questions.length) : setSession(null))} />;
  }
  return <PracticeSetup setup={setup} setParams={setParams} onStart={() => void start()} starting={starting} error={error} />;
}

function useSetupField(params: URLSearchParams, setParams: (next: URLSearchParams, options?: { replace?: boolean }) => void) {
  return (key: string, value: string) => { const next = new URLSearchParams(params); if (value && value !== 'false') next.set(key, value); else next.delete(key); setParams(next, { replace: true }); };
}

function PracticeSetup({ setup, setParams, onStart, starting, error }: { setup: Setup; setParams: (next: URLSearchParams, options?: { replace?: boolean }) => void; onStart: () => void; starting: boolean; error: string }) {
  const [params] = useSearchParams();
  const set = useSetupField(params, setParams);
  const subjects = useSubjects();
  const months = useMonths();
  const years = useQuery({ queryKey: ['practice-years'], queryFn: () => getJson<number[]>('/practice/years'), staleTime: 300000 });
  const available = useQuery({ queryKey: ['practice-available', setupQuery(setup, 0)], placeholderData: (previous) => previous, queryFn: async () => (await apiRequest<SessionData>(`/practice/session?${setupQuery(setup, 0)}`)).data.available });
  const progress = useProgress();
  const past = setup.source !== 'CA'; const news = setup.source !== 'PYQ';
  const matching = available.data ? (setup.source === 'PYQ' ? available.data.pyq : setup.source === 'CA' ? available.data.ca : available.data.pyq + available.data.ca) : undefined;
  const count = Math.min(setup.count, matching ?? setup.count);
  const filtered = Boolean(setup.subjectId || setup.format || (past && (setup.year || setup.currentAffairs)) || (news && setup.month));
  return <section className="mx-auto max-w-3xl space-y-6">
    <div><h1>Set up your practice</h1><p className="mt-2 text-slate-600">Each right answer is 1 point. Answers appear as soon as you choose.</p></div>
    {progress.data && <div className="card flex flex-wrap items-center gap-x-6 gap-y-2 p-4"><span className="flex items-center gap-2 font-semibold"><Flame lit={progress.data.streak.studiedToday || progress.data.streak.current > 0} size={22} />{progress.data.streak.current}-day streak</span><span className="text-sm text-slate-600">{progress.data.practice.attempted} practised · {progress.data.practice.points} points · {progress.data.practice.accuracy}% right</span><Link to="/profile" className="ml-auto text-sm font-medium text-pen underline">Full progress</Link></div>}

    <fieldset className="space-y-2"><legend className="text-lg font-semibold">What do you want to practise?</legend>
      <div className="grid gap-2 sm:grid-cols-3">{SOURCES.map((source) => <label key={source.value} className={`flex min-h-[44px] cursor-pointer flex-col rounded-2xl border p-4 has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-pen ${setup.source === source.value ? 'border-pen bg-surface ring-2 ring-pen' : 'border-line bg-surface/60'}`}>
        <input type="radio" name="source" className="sr-only" checked={setup.source === source.value} onChange={() => set('source', source.value)} />
        <span className="font-semibold">{source.name}</span><span className="mt-1 text-sm text-slate-600">{source.hint}</span></label>)}</div>
    </fieldset>

    <fieldset className="space-y-3"><legend className="text-lg font-semibold">Narrow it down <span className="text-sm font-normal text-slate-600">(optional)</span></legend>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <select aria-label="Subject" value={setup.subjectId} onChange={(e) => set('subjectId', e.target.value)} className="field"><option value="">All subjects</option>{subjects.data?.map((subject) => <option key={subject.id} value={subject.id}>{subject.nameEn}</option>)}</select>
        <select aria-label="Question style" value={setup.format} onChange={(e) => set('format', e.target.value)} className="field"><option value="">Any question style</option>{FORMATS.map((format) => <option key={format} value={format}>{labelFor(formatLabels, format)}</option>)}</select>
        {past && <select aria-label="Exam year" value={setup.year} onChange={(e) => set('year', e.target.value)} className="field"><option value="">All exam years</option>{years.data?.map((year) => <option key={year} value={year}>{year}</option>)}</select>}
        {news && <select aria-label="Magazine month" value={setup.month} onChange={(e) => set('month', e.target.value)} className="field"><option value="">All months</option>{months.data?.map((m) => <option key={m.month} value={m.month}>{monthLabel(m.month)} ({m.questions})</option>)}</select>}
      </div>
      {past && <label className="flex min-h-[44px] items-center gap-3"><input type="checkbox" checked={setup.currentAffairs} onChange={(e) => set('currentAffairs', e.target.checked ? 'true' : '')} className="h-5 w-5" /><span>Only past questions that were based on current affairs</span></label>}
      {filtered && <button type="button" onClick={() => setParams(new URLSearchParams({ source: setup.source, count: String(setup.count) }), { replace: true })} className="min-h-[44px] text-sm font-medium text-pen underline">Clear filters</button>}
    </fieldset>

    <fieldset className="space-y-2"><legend className="text-lg font-semibold">How many questions?</legend>
      <div className="flex flex-wrap gap-2">{COUNTS.map((n) => <button type="button" key={n} aria-pressed={setup.count === n} onClick={() => set('count', String(n))} className={`min-h-[44px] min-w-[56px] rounded-full border px-4 font-semibold ${setup.count === n ? 'border-ink bg-ink text-on-ink' : 'border-line bg-surface'}`}>{n}</button>)}</div>
    </fieldset>

    <div className="space-y-2">
      <button type="button" onClick={onStart} disabled={starting || matching === 0} className="btn-primary w-full disabled:opacity-50 sm:w-auto">{starting ? 'Getting your questions…' : matching === 0 ? 'No questions match' : `Start ${count || setup.count} questions`}</button>
      <p className="text-sm text-slate-600" aria-live="polite">{matching === undefined ? ' ' : matching === 0 ? 'Nothing matches these choices. Try fewer filters.' : `${matching} question${matching === 1 ? '' : 's'} match${matching === 1 ? 'es' : ''}${setup.source === 'MIXED' && available.data ? ` (${available.data.pyq} past, ${available.data.ca} current affairs)` : ''}.`}</p>
      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-red-700">{error}</p>}
    </div>
    <p className="text-sm text-slate-600">Want exam-style marking with negative marks? Use <Link to="/pyqs/solve" className="font-medium text-pen underline">Solve past papers</Link>.</p>
  </section>;
}

function Player({ questions, index, results, onResult, onNext, onExit }: { questions: SessionQuestion[]; index: number; results: SessionResult[]; onResult: (result: SessionResult) => void; onNext: () => void; onExit: () => void }) {
  const { t } = useLanguage();
  const question = questions[index]!;
  const correct = results.filter((result) => result.outcome === 'correct').length;
  const last = index + 1 >= questions.length;
  const record = (reply: Reply) => onResult({ question, outcome: reply.outcome, points: reply.points, repeat: Boolean(reply.repeat), correctLabel: question.options.find((option) => option.id === reply.correctOptionId)?.label });
  const next = <div className="flex flex-wrap items-center gap-3"><button type="button" onClick={onNext} className="btn-primary w-full sm:w-auto">{last ? t('seeResults') : t('nextQuestion')}</button>{question.article && <Link to={`/news/${question.article.id}`} className="text-sm font-medium text-pen underline">Read: {question.article.headlineEn}</Link>}</div>;
  return <section className="mx-auto max-w-3xl space-y-5">
    <div className="flex items-start justify-between gap-3"><BackButton to="/practice" where="practice setup" onClick={onExit} /><SoundToggle /></div>
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-3 text-sm"><span className="font-semibold text-pen">Question {index + 1} of {questions.length}</span><span className="text-slate-600">{correct} right so far</span></div>
      <div role="progressbar" aria-label="Progress through this set" aria-valuemin={0} aria-valuemax={questions.length} aria-valuenow={results.length} className="h-2 overflow-hidden rounded-full bg-line"><div className="h-full rounded-full bg-pen transition-[width]" style={{ width: `${(results.length / questions.length) * 100}%` }} /></div>
      <p className="text-sm text-slate-600">{question.kind === 'PYQ' ? `Past question${question.paper?.year ? ` · ${question.paper.year}` : ''}` : 'Current affairs'}{question.subject ? ` · ${question.subject}` : ''} · {labelFor(formatLabels, question.format)}</p>
    </div>
    <PyqAnswer key={question.id} question={question} mode="PRACTICE" submit={question.kind === 'CA' ? (label) => submitCaAnswer(question.id, label) : undefined} onAnswered={record}
      onSkip={(reply) => { onResult({ question, outcome: 'skipped', points: 0, repeat: false, correctLabel: question.options.find((option) => option.id === reply.correctOptionId)?.label }); onNext(); }}>{next}</PyqAnswer>
    <button type="button" onClick={onExit} className="min-h-[44px] text-sm text-slate-600 underline">End this set</button>
  </section>;
}

function Summary({ results, setup, onAgain, onChange, busy }: { results: SessionResult[]; setup: Setup; onAgain: () => void; onChange: () => void; busy: boolean }) {
  const totals = summarize(results);
  const review = results.filter((result) => result.outcome === 'wrong' || result.outcome === 'skipped');
  const signedIn = Boolean(localStorage.getItem('affairz_token'));
  return <section className="mx-auto max-w-3xl space-y-6">
    <BackButton to="/practice" where="practice setup" onClick={onChange} />
    <div className="card space-y-3 p-6 text-center"><p className="text-sm font-semibold text-pen">Set complete</p>
      <p className="font-display text-5xl font-bold">{totals.correct} / {totals.total}</p>
      <p className="text-slate-600">{totals.accuracy}% of the questions you answered were right · {totals.points} point{totals.points === 1 ? '' : 's'}</p>
      <div className="mx-auto grid max-w-sm grid-cols-3 gap-2 text-sm"><span className="rounded-xl bg-ok-soft p-2 text-ok"><strong className="block text-lg">{totals.correct}</strong>right</span><span className="rounded-xl bg-bad-soft p-2 text-bad"><strong className="block text-lg">{totals.wrong}</strong>wrong</span><span className="rounded-xl bg-slate-100 p-2 text-slate-700"><strong className="block text-lg">{totals.skipped}</strong>skipped</span></div>
      {!signedIn && <p className="text-sm text-slate-600"><Link to="/signup?next=/practice" className="font-medium text-pen underline">Create an account</Link> to save your points and keep a daily streak.</p>}
    </div>
    <div className="flex flex-col gap-2 sm:flex-row"><button type="button" onClick={onAgain} disabled={busy} className="btn-primary">{busy ? 'Loading…' : `Practice ${setup.count} more`}</button><button type="button" onClick={onChange} className="btn-ghost">Change filters</button></div>
    {review.length > 0 && <section className="card p-5"><h2>Worth another look</h2><ul className="mt-3 divide-y divide-line">{review.map((result) => { const answer = result.question.options.find((option) => option.label === result.correctLabel); return <li key={result.question.id} className="space-y-1 py-3">
      <Localized as="p" className="line-clamp-3 whitespace-pre-line font-medium" en={result.question.questionEn} hi={result.question.questionHi} />
      {answer && <p className="text-sm text-ok">Answer: {answer.label}. <Localized en={answer.textEn} hi={answer.textHi} /></p>}
      {result.outcome === 'skipped' && <p className="text-sm text-slate-600">Skipped</p>}
      <p className="text-sm">{result.question.kind === 'PYQ' ? <Link to={`/pyqs/${result.question.id}`} className="text-pen underline">Open this question</Link> : result.question.article && <Link to={`/news/${result.question.article.id}`} className="text-pen underline">Read the article</Link>}</p></li>; })}</ul></section>}
  </section>;
}
