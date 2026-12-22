import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { apiRequest, getJson } from '../../lib/api';
import { Flame } from '../Flame';
import { useProgress } from '../../lib/progress';
import { formatLabels, labelFor } from '../../lib/patternLabels';
import { monthLabel, useMonths, useSubjects } from '../../lib/months';
import { COUNTS, FORMATS, SOURCES, setupQuery, type SessionData, type Setup } from '../../lib/practiceSession';

function useSetupField(params: URLSearchParams, setParams: (next: URLSearchParams, options?: { replace?: boolean }) => void) {
  return (key: string, value: string) => { const next = new URLSearchParams(params); if (value && value !== 'false') next.set(key, value); else next.delete(key); setParams(next, { replace: true }); };
}

export function PracticeSetup({ setup, setParams, onStart, starting, error }: { setup: Setup; setParams: (next: URLSearchParams, options?: { replace?: boolean }) => void; onStart: () => void; starting: boolean; error: string }) {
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
    <div><h1>Set up your practice</h1><p className="mt-2 text-muted">Practice mode: each right answer is 1 point and a wrong answer loses nothing. Answers appear as soon as you choose.</p></div>
    {progress.data && <div className="card flex flex-wrap items-center gap-x-6 gap-y-2 p-4"><span className="flex items-center gap-2 font-semibold"><Flame lit={progress.data.streak.studiedToday || progress.data.streak.current > 0} size={22} />{progress.data.streak.current}-day streak</span><span className="text-sm text-muted">{progress.data.practice.attempted} practised · {progress.data.practice.points} points · {progress.data.practice.accuracy}% right</span><Link to="/profile" className="ml-auto text-sm font-medium text-pen underline">Full progress</Link></div>}

    <fieldset className="space-y-2"><legend className="text-lg font-semibold">What do you want to practise?</legend>
      <div className="grid gap-2 sm:grid-cols-3">{SOURCES.map((source) => <label key={source.value} className={`flex min-h-[44px] cursor-pointer flex-col rounded-2xl border p-4 has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-pen ${setup.source === source.value ? 'border-pen bg-surface ring-2 ring-pen' : 'border-line bg-surface/60'}`}>
        <input type="radio" name="source" className="sr-only" checked={setup.source === source.value} onChange={() => set('source', source.value)} />
        <span className="font-semibold">{source.name}</span><span className="mt-1 text-sm text-muted">{source.hint}</span></label>)}</div>
    </fieldset>

    <fieldset className="space-y-3"><legend className="text-lg font-semibold">Narrow it down <span className="text-sm font-normal text-muted">(optional)</span></legend>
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
      <p className="text-sm text-muted" aria-live="polite">{matching === undefined ? ' ' : matching === 0 ? 'Nothing matches these choices. Try fewer filters.' : `${matching} question${matching === 1 ? '' : 's'} match${matching === 1 ? 'es' : ''}${setup.source === 'MIXED' && available.data ? ` (${available.data.pyq} past, ${available.data.ca} current affairs)` : ''}.`}</p>
      {error && <p role="alert" className="rounded-xl bg-bad-soft p-3 text-bad">{error}</p>}
    </div>
    <p className="text-sm text-muted">Want exam-style marking with negative marks? Use <Link to="/pyqs/solve" className="font-medium text-pen underline">Solve past papers</Link>.</p>
  </section>;
}
