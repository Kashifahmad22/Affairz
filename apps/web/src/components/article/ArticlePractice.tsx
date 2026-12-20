import * as React from 'react';
import { useMutation } from '@tanstack/react-query';
import { QuestionBody } from '../QuestionBody';
import { OptionButton } from '../OptionButton';
import { playCorrect, primeSound } from '../../lib/sound';
import { apiRequest } from '../../lib/api';
import type { PracticeQuestion } from './types';

export function ArticlePractice({ questions }: { questions: PracticeQuestion[] }) {
  return <section className="space-y-4"><div><h2 className="text-2xl">Practice on this news</h2><p className="text-sm text-faint">Practice questions written for this topic in the styles UPPCS uses. They are not previous-year questions.</p></div>{questions.map((question, index) => <PracticeItem key={question.id} number={index + 1} question={question} />)}</section>;
}

function PracticeItem({ number, question }: { number: number; question: PracticeQuestion }) {
  const [picked, setPicked] = React.useState<string>();
  const check = useMutation({ mutationFn: (label: string) => apiRequest<{ correct: boolean; correctLabel: string; explanationEn: string }>(`/news/practice/${question.id}/check`, { method: 'POST', body: JSON.stringify({ label }) }).then((response) => response.data), onMutate: (label) => setPicked(label), onSuccess: (r) => { if (r.correct) playCorrect(); } });
  const result = check.data;
  return <div className="space-y-3 card p-5"><p className="text-xs font-medium text-faint">Question {number}</p><QuestionBody text={question.questionEn} size="md" /><div className="space-y-2">{question.options.map((option) => <OptionButton key={option.label} label={option.label} text={option.textEn} state={result ? (option.label === result.correctLabel ? 'correct' : option.label === picked ? 'wrong' : 'muted') : 'idle'} disabled={Boolean(result) || check.isPending} onClick={() => { primeSound(); check.mutate(option.label); }} />)}</div>{check.isError && <p role="alert" className="text-sm text-bad">Could not check the answer. Please try again.</p>}{result && <p role="status" className="rounded-lg bg-chip p-3 text-sm"><strong>{result.correct ? 'Correct.' : `Not quite. The answer is ${result.correctLabel}.`}</strong> {result.explanationEn}</p>}</div>;
}
