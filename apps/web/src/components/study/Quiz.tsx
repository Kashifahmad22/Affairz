import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { QuestionBody } from '../QuestionBody';
import { OptionButton } from '../OptionButton';
import { SkeletonList } from '../Skeleton';
import { playCorrect, primeSound } from '../../lib/sound';
import { apiRequest, getJson } from '../../lib/api';
import { recordStudyDay } from '../../lib/study';
import { filterQuery } from './useStudyArticles';

type QuizQuestion = { id: string; questionEn: string; options: { label: string; textEn: string }[]; currentAffair: { id: string; headlineEn: string } };

export function Quiz({ subjectId, month }: { subjectId: string; month: string }) {
  const [round, setRound] = useState(0);
  const [position, setPosition] = useState(0);
  const [picked, setPicked] = useState<string>();
  const [score, setScore] = useState(0);
  const query = useQuery({ queryKey: ['quiz', subjectId, month, round], staleTime: Infinity, gcTime: 0, queryFn: () => getJson<QuizQuestion[]>(`/news/quiz?count=10&${filterQuery(subjectId, month)}`) });
  const question = query.data?.[position];
  const check = useMutation({ mutationFn: (label: string) => apiRequest<{ correct: boolean; correctLabel: string; explanationEn: string }>(`/news/practice/${question!.id}/check`, { method: 'POST', body: JSON.stringify({ label }) }).then((r) => r.data), onMutate: setPicked, onSuccess: (r) => { if (r.correct) { setScore((s) => s + 1); playCorrect(); } recordStudyDay(); window.dispatchEvent(new Event('affairz-study')); } });
  const restart = () => { setRound((r) => r + 1); setPosition(0); setScore(0); setPicked(undefined); check.reset(); };
  if (query.isLoading) return <SkeletonList rows={3} />;
  if (query.isError) return <p role="alert" className="rounded-2xl bg-bad-soft p-4 text-bad">Could not load the quiz. Please try again.</p>;
  if (!query.data?.length) return <p className="rounded-2xl border border-dashed border-line bg-surface p-8 text-faint">No practice questions are published for this subject yet.</p>;
  if (!question) return <div className="card p-8 text-center"><p className="text-4xl font-bold text-pen">{score} / {query.data.length}</p><p className="mt-2 text-muted">Practice questions are AI-drafted and reviewed by editors.</p><button onClick={restart} className="btn-primary mt-4">New quiz</button></div>;
  const result = check.data;
  return <div className="space-y-4"><p className="text-sm text-faint">Question {position + 1} of {query.data.length}</p>
    <div className="space-y-3 card p-5"><QuestionBody text={question.questionEn} size="md" />
      <div className="space-y-2">{question.options.map((option) => <OptionButton key={option.label} label={option.label} text={option.textEn} state={result ? (option.label === result.correctLabel ? 'correct' : option.label === picked ? 'wrong' : 'muted') : 'idle'} disabled={Boolean(result) || check.isPending} onClick={() => { primeSound(); check.mutate(option.label); }} />)}</div>
      {check.isError && <p role="alert" className="text-sm text-bad">Could not check the answer. Please try again.</p>}
      {result && <p role="status" className="rounded-lg bg-chip p-3 text-sm"><strong>{result.correct ? 'Correct.' : `Not quite. The answer is ${result.correctLabel}.`}</strong> {result.explanationEn}</p>}
    </div>
    {result && <div className="flex items-center justify-between"><Link to={`/news/${question.currentAffair.id}`} className="text-sm text-pen underline">Read: {question.currentAffair.headlineEn}</Link><button onClick={() => { setPosition((p) => p + 1); setPicked(undefined); check.reset(); }} className="btn-primary">{position + 1 === query.data.length ? 'See score' : 'Next'}</button></div>}
  </div>;
}
