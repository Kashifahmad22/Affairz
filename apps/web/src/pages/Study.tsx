import { BackButton } from '../components/BackButton';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { getJson } from '../lib/api';
import { monthLabel, useMonths } from '../lib/months';
import { Flashcards } from '../components/study/Flashcards';
import { Quiz } from '../components/study/Quiz';
import { Notes } from '../components/study/Notes';
import { Progress } from '../components/study/Progress';
import { Streak } from '../components/study/Streak';
import { MistakesTab } from '../components/study/MistakesTab';
import { SavedTab } from '../components/study/SavedTab';
import { RevisionOverview } from '../components/study/RevisionOverview';

type Subject = { id: string; nameEn: string };
const tabs = [['flashcards', 'Flashcards'], ['quiz', 'Quiz'], ['notes', 'Notes'], ['mistakes', 'My mistakes'], ['saved', 'Saved'], ['progress', 'My progress']] as const;
const select = 'field';

export function Study() {
  const [params, setParams] = useSearchParams();
  const months = useMonths();
  const tab = tabs.find(([key]) => key === params.get('tab'))?.[0] ?? 'flashcards';
  const subjectId = params.get('subjectId') ?? '';
  const month = /^\d{4}-\d{2}$/.test(params.get('month') ?? '') ? params.get('month')! : '';
  const subjects = useQuery({ queryKey: ['catalog-subjects'], queryFn: () => getJson<Subject[]>('/catalog/subjects'), staleTime: 300000 });
  const set = (key: string, value: string) => { const next = new URLSearchParams(params); if (value) next.set(key, value); else next.delete(key); setParams(next, { replace: true }); };
  return <section className="space-y-6">
    <BackButton to="/" where="home" />
    <div><h1>Study</h1><p className="mt-3 max-w-2xl text-muted">Turn what you read into what you remember: flashcards from key facts, quick quizzes, and subject-wise notes. Your flashcard progress is saved on this device.</p></div>
    <Streak />
    <RevisionOverview tab={tab} />
    <div className="space-y-3 md:flex md:flex-wrap md:items-center md:gap-3 md:space-y-0">
      <div role="tablist" className="-mx-4 flex gap-1 overflow-x-auto px-4 pb-1 md:mx-0 md:overflow-visible md:p-0">{tabs.map(([key, label]) => <button key={key} role="tab" aria-selected={tab === key} onClick={() => set('tab', key)} className={`min-h-[44px] flex-none rounded-full border px-4 text-sm font-medium ${tab === key ? 'border-pen bg-pen text-on-accent' : 'border-line bg-surface text-ink'}`}>{label}</button>)}</div>
      <div className="grid grid-cols-2 gap-2 md:flex">{tab !== 'progress' && tab !== 'saved' && <select aria-label="Subject" value={subjectId} onChange={(e) => set('subjectId', e.target.value)} className={select}><option value="">All subjects</option>{subjects.data?.map((subject) => <option key={subject.id} value={subject.id}>{subject.nameEn}</option>)}</select>}
      {tab !== 'mistakes' && tab !== 'saved' && <select aria-label="Month" value={month} onChange={(e) => set('month', e.target.value)} className={select}><option value="">Any month</option>{(months.data ?? []).map((m) => <option key={m.month} value={m.month}>{monthLabel(m.month)}</option>)}</select>}</div>
    </div>
    {tab === 'flashcards' ? <Flashcards subjectId={subjectId} month={month} /> : tab === 'quiz' ? <Quiz subjectId={subjectId} month={month} /> : tab === 'notes' ? <Notes subjectId={subjectId} month={month} /> : tab === 'mistakes' ? <MistakesTab subjectId={subjectId} /> : tab === 'saved' ? <SavedTab /> : <Progress month={month} />}
  </section>;
}
