import { useLanguage } from '../lib/useLanguage';
import { QuestionBody } from '../components/QuestionBody';
import { playCorrect, primeSound } from '../lib/sound';
import { BackButton } from '../components/BackButton';
import { SkeletonList } from '../components/Skeleton';
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { OptionButton } from '../components/OptionButton';
import { useProgress } from '../lib/progress';
import { useMutation, useQuery } from '@tanstack/react-query';
import { apiRequest, getJson } from '../lib/api';
import { monthLabel, useMonths } from '../lib/months';
import { buildCards, groupBySubject, loadMarks, orderDeck, progressBySubject, recordStudyDay, loadDays, streakStats, saveMarks, type Mark, type StudyArticle } from '../lib/study';

type Subject = { id: string; nameEn: string };
type QuizQuestion = { id: string; questionEn: string; options: { label: string; textEn: string }[]; currentAffair: { id: string; headlineEn: string } };
const tabs = [['flashcards', 'Flashcards'], ['quiz', 'Quiz'], ['notes', 'Notes'], ['progress', 'My progress']] as const;
const select = 'field';

const filterQuery = (subjectId: string, month: string) => [subjectId && `subjectId=${subjectId}`, month && `month=${month}`].filter(Boolean).join('&');

function useArticles(subjectId: string, month: string) {
  return useQuery({ queryKey: ['study', subjectId, month], queryFn: () => getJson<StudyArticle[]>(`/news/study?limit=100&${filterQuery(subjectId, month)}`) });
}

function Flashcards({ subjectId, month }: { subjectId: string; month: string }) {
  const query = useArticles(subjectId, month);
  const [marks, setMarks] = useState(loadMarks);
  const [hideKnown, setHideKnown] = useState(false);
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const cards = useMemo(() => buildCards(query.data ?? []), [query.data]);
  const [deck, setDeck] = useState<typeof cards>([]);
  const [deckKey, setDeckKey] = useState('');
  const key = `${subjectId}|${month}|${hideKnown}|${cards.length}`;
  if (key !== deckKey && cards.length >= 0 && query.data) { setDeckKey(key); setDeck(orderDeck(cards, marks, hideKnown)); setIndex(0); setFlipped(false); }
  const known = cards.filter((card) => marks[card.id] === 'known').length;
  const mark = (value: Mark) => {
    const card = deck[index]; if (!card) return;
    const next = { ...marks, [card.id]: value }; setMarks(next); saveMarks(next); recordStudyDay(); window.dispatchEvent(new Event('affairz-study')); setFlipped(false); setIndex((i) => i + 1);
  };
  if (query.isLoading) return <SkeletonList rows={3} />;
  if (query.isError) return <p role="alert" className="rounded-2xl bg-red-50 p-4 text-red-700">Could not load flashcards. Please try again.</p>;
  if (!cards.length) return <p className="rounded-2xl border border-dashed border-slate-300 bg-surface p-8 text-slate-500">Flashcards appear once current affairs are published.</p>;
  const card = deck[index];
  return <div className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-slate-600"><span>{known} of {cards.length} cards known</span><label className="flex min-h-[44px] items-center gap-2"><input className="h-5 w-5" type="checkbox" checked={hideKnown} onChange={(e) => setHideKnown(e.target.checked)} /> Hide cards I know</label></div>
    {!card ? <div className="card p-8 text-center"><p className="text-xl">Deck finished.</p><p className="mt-2 text-slate-600">{deck.length} cards reviewed this round.</p><button onClick={() => { setDeckKey(''); }} className="btn-primary mt-4">Start again</button></div> : <>
      <p className="text-sm text-slate-500">Card {index + 1} of {deck.length} · {card.subject}</p>
      <button onClick={() => setFlipped((f) => !f)} aria-label="Flip card" className="card block min-h-[16rem] w-full p-6 text-left transition-colors hover:border-pen md:min-h-[18rem] md:p-10"><p className="text-sm font-semibold text-pen">{flipped ? 'Fact' : 'What do you remember about…'}</p><p className={`mt-4 whitespace-pre-wrap ${flipped ? 'text-xl' : 'text-2xl font-medium'}`}>{flipped ? card.back : card.front}</p>{!flipped && <p className="mt-6 text-sm text-slate-600">Tap to reveal</p>}</button>
      {flipped ? <div className="flex gap-3"><button onClick={() => mark('again')} className="btn-ghost flex-1">Practise again</button><button onClick={() => mark('known')} className="btn-primary flex-1">I know this</button></div> : null}
      <Link to={`/news/${card.articleId}`} className="inline-block text-sm text-pen underline">Open the full article</Link></>}
  </div>;
}

function Quiz({ subjectId, month }: { subjectId: string; month: string }) {
  const [round, setRound] = useState(0);
  const [position, setPosition] = useState(0);
  const [picked, setPicked] = useState<string>();
  const [score, setScore] = useState(0);
  const query = useQuery({ queryKey: ['quiz', subjectId, month, round], staleTime: Infinity, gcTime: 0, queryFn: () => getJson<QuizQuestion[]>(`/news/quiz?count=10&${filterQuery(subjectId, month)}`) });
  const question = query.data?.[position];
  const check = useMutation({ mutationFn: (label: string) => apiRequest<{ correct: boolean; correctLabel: string; explanationEn: string }>(`/news/practice/${question!.id}/check`, { method: 'POST', body: JSON.stringify({ label }) }).then((r) => r.data), onMutate: setPicked, onSuccess: (r) => { if (r.correct) { setScore((s) => s + 1); playCorrect(); } recordStudyDay(); window.dispatchEvent(new Event('affairz-study')); } });
  const restart = () => { setRound((r) => r + 1); setPosition(0); setScore(0); setPicked(undefined); check.reset(); };
  if (query.isLoading) return <SkeletonList rows={3} />;
  if (query.isError) return <p role="alert" className="rounded-2xl bg-red-50 p-4 text-red-700">Could not load the quiz. Please try again.</p>;
  if (!query.data?.length) return <p className="rounded-2xl border border-dashed border-slate-300 bg-surface p-8 text-slate-500">No practice questions are published for this subject yet.</p>;
  if (!question) return <div className="card p-8 text-center"><p className="text-4xl font-bold text-pen">{score} / {query.data.length}</p><p className="mt-2 text-slate-600">Practice questions are AI-drafted and reviewed by editors.</p><button onClick={restart} className="btn-primary mt-4">New quiz</button></div>;
  const result = check.data;
  return <div className="space-y-4"><p className="text-sm text-slate-500">Question {position + 1} of {query.data.length}</p>
    <div className="space-y-3 card p-5"><QuestionBody text={question.questionEn} size="md" />
      <div className="space-y-2">{question.options.map((option) => <OptionButton key={option.label} label={option.label} text={option.textEn} state={result ? (option.label === result.correctLabel ? 'correct' : option.label === picked ? 'wrong' : 'muted') : 'idle'} disabled={Boolean(result) || check.isPending} onClick={() => { primeSound(); check.mutate(option.label); }} />)}</div>
      {check.isError && <p role="alert" className="text-sm text-red-700">Could not check the answer. Please try again.</p>}
      {result && <p role="status" className="rounded-lg bg-slate-50 p-3 text-sm"><strong>{result.correct ? 'Correct.' : `Not quite. The answer is ${result.correctLabel}.`}</strong> {result.explanationEn}</p>}
    </div>
    {result && <div className="flex items-center justify-between"><Link to={`/news/${question.currentAffair.id}`} className="text-sm text-pen underline">Read: {question.currentAffair.headlineEn}</Link><button onClick={() => { setPosition((p) => p + 1); setPicked(undefined); check.reset(); }} className="btn-primary">{position + 1 === query.data.length ? 'See score' : 'Next'}</button></div>}
  </div>;
}

function Progress({ month }: { month: string }) {
  const query = useArticles('', month);
  const marks = useMemo(loadMarks, []);
  const rows = useMemo(() => progressBySubject(buildCards(query.data ?? []), marks), [query.data, marks]);
  if (query.isLoading) return <SkeletonList rows={3} />;
  if (query.isError) return <p role="alert" className="rounded-2xl bg-red-50 p-4 text-red-700">Could not load your progress. Please try again.</p>;
  if (!rows.length) return <p className="rounded-2xl border border-dashed border-slate-300 bg-surface p-8 text-slate-500">Progress appears once you study some flashcards.</p>;
  const weak = rows.filter((row) => row.again > 0);
  return <div className="space-y-4"><p className="text-sm text-slate-600">{weak.length ? `Revise first: ${weak.map((row) => row.subject).join(', ')}.` : 'Nothing marked for more practice yet. Mark flashcards "Practise again" to see weak subjects here.'} Progress is saved on this device.</p>
    {rows.map((row) => { const pct = (n: number) => `${Math.round((n / row.total) * 100)}%`; return <div key={row.subject} className="card p-5"><div className="flex items-baseline justify-between gap-3"><h2 className="text-lg font-semibold">{row.subject}</h2><span className="text-sm text-slate-500">{row.known} known · {row.again} to practise · {row.unseen} new</span></div><div className="mt-2 flex h-2 overflow-hidden rounded-full bg-slate-100"><div className="bg-green-600" style={{ width: pct(row.known) }} /><div className="bg-mark text-ink" style={{ width: pct(row.again) }} /></div>{row.again > 0 && <p className="mt-2 text-sm"><Link className="text-pen underline" to={`/study?tab=flashcards${month ? `&month=${month}` : ''}`}>Practise flashcards</Link></p>}</div>; })}
  </div>;
}

function Notes({ subjectId, month }: { subjectId: string; month: string }) {
  const query = useArticles(subjectId, month);
  if (query.isLoading) return <SkeletonList rows={3} />;
  if (query.isError) return <p role="alert" className="rounded-2xl bg-red-50 p-4 text-red-700">Could not load notes. Please try again.</p>;
  const groups = groupBySubject(query.data ?? []);
  if (!groups.length) return <p className="rounded-2xl border border-dashed border-slate-300 bg-surface p-8 text-slate-500">Notes appear once current affairs are published.</p>;
  return <div className="space-y-6"><button onClick={() => window.print()} className="btn-ghost w-full sm:w-auto print:hidden">Print or save as PDF</button>
    {groups.map((group) => <section key={group.subject} className="card p-6"><h2 className="text-2xl">{group.subject}</h2><div className="mt-4 space-y-5">{group.articles.map((article) => { const list = Array.isArray(article.importantFacts) ? (article.importantFacts as unknown[]).filter((f): f is string => typeof f === 'string') : []; return <article key={article.id}><h3 className="font-semibold"><Link to={`/news/${article.id}`}>{article.headlineEn}</Link></h3><p className="mt-1 text-slate-700">{article.summaryEn}</p>{list.length > 0 && <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-700">{list.map((fact) => <li key={fact}>{fact}</li>)}</ul>}</article>; })}</div></section>)}
  </div>;
}

function Streak() {
  const server = useProgress();
  const [days, setDays] = useState(loadDays);
  useEffect(() => { const update = () => setDays(loadDays()); window.addEventListener('affairz-study', update); return () => window.removeEventListener('affairz-study', update); }, []);
  const { current, best, studiedToday } = server.data?.streak ?? streakStats(days);
  return <p role="status" className="card px-4 py-3 text-sm text-slate-700 md:px-5"><strong className="text-lg text-pen">{current}-day streak</strong> · best {best} · {studiedToday ? 'You have studied today.' : current > 0 ? 'Study today to keep it going.' : 'Study a card or quiz question to start one.'}</p>;
}

export function Study() {
  const { language, t } = useLanguage();
  const [params, setParams] = useSearchParams();
  const months = useMonths();
  const tab = tabs.find(([key]) => key === params.get('tab'))?.[0] ?? 'flashcards';
  const subjectId = params.get('subjectId') ?? '';
  const month = /^\d{4}-\d{2}$/.test(params.get('month') ?? '') ? params.get('month')! : '';
  const subjects = useQuery({ queryKey: ['catalog-subjects'], queryFn: () => getJson<Subject[]>('/catalog/subjects'), staleTime: 300000 });
  const set = (key: string, value: string) => { const next = new URLSearchParams(params); if (value) next.set(key, value); else next.delete(key); setParams(next, { replace: true }); };
  return <section className="space-y-6">
    <BackButton to="/" where="home" />
    <div><h1>{t('study')}</h1><p className="mt-3 max-w-2xl text-slate-600">Turn what you read into what you remember: flashcards from key facts, quick quizzes, and subject-wise notes. Your flashcard progress is saved on this device.</p></div>
    <Streak />
    <div className="space-y-3 md:flex md:flex-wrap md:items-center md:gap-3 md:space-y-0">
      <div role="tablist" className="-mx-4 flex gap-1 overflow-x-auto px-4 pb-1 md:mx-0 md:overflow-visible md:p-0">{tabs.map(([key, label]) => <button key={key} role="tab" aria-selected={tab === key} onClick={() => set('tab', key)} className={`min-h-[44px] flex-none rounded-full border px-4 text-sm font-medium ${tab === key ? 'border-pen bg-pen text-on-accent' : 'border-line bg-surface text-slate-700'}`}>{label}</button>)}</div>
      <div className="grid grid-cols-2 gap-2 md:flex">{tab !== 'progress' && <select aria-label="Subject" value={subjectId} onChange={(e) => set('subjectId', e.target.value)} className={select}><option value="">All subjects</option>{subjects.data?.map((subject) => <option key={subject.id} value={subject.id}>{subject.nameEn}</option>)}</select>}
      <select aria-label="Month" value={month} onChange={(e) => set('month', e.target.value)} className={select}><option value="">Any month</option>{(months.data ?? []).map((m) => <option key={m.month} value={m.month}>{monthLabel(m.month)}</option>)}</select></div>
    </div>
    {language === 'hi' && <p role="note" className="rounded-xl bg-pen-soft px-4 py-3 text-sm">फ़्लैशकार्ड, क्विज़ और नोट्स अभी केवल अंग्रेज़ी में उपलब्ध हैं।</p>}
    <div lang="en">{tab === 'flashcards' ? <Flashcards subjectId={subjectId} month={month} /> : tab === 'quiz' ? <Quiz subjectId={subjectId} month={month} /> : tab === 'notes' ? <Notes subjectId={subjectId} month={month} /> : <Progress month={month} />}</div>
  </section>;
}
