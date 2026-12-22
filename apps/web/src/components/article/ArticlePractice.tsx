import * as React from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { QuestionBody } from '../QuestionBody';
import { OptionButton } from '../OptionButton';
import type { Reply } from '../PyqAnswer';
import { playCorrect, primeSound } from '../../lib/sound';
import { answerOnce, newTracker } from '../../lib/articlePractice';
import { isSignedIn } from '../../lib/progress';
import { sectionDomId } from '../../lib/articleView';
import type { PracticeQuestion } from './types';

/** AI-drafted questions for this article. A signed-in student's answers are saved (and count toward the streak); a visitor's are only checked. */
export function ArticlePractice({ questions }: { questions: PracticeQuestion[] }) {
  const signedIn = isSignedIn();
  return <section id={sectionDomId('practice')} aria-labelledby="practice-heading" className="scroll-mt-28 space-y-4"><div><h2 id="practice-heading" tabIndex={-1} className="text-2xl">Practice this article</h2><p className="text-sm text-faint">AI-drafted practice questions on this news, in the styles UPPCS uses. They are not previous-year questions.{signedIn ? ' Your answers are saved to your progress.' : ' Sign in to save your answers to your progress.'}</p></div>{questions.map((question, index) => <PracticeItem key={question.id} number={index + 1} question={question} signedIn={signedIn} />)}</section>;
}

function PracticeItem({ number, question, signedIn }: { number: number; question: PracticeQuestion; signedIn: boolean }) {
  const queryClient = useQueryClient();
  const [picked, setPicked] = React.useState<string>();
  const tracker = React.useRef(newTracker());
  const busy = React.useRef(false);
  const answer = useMutation({
    mutationFn: (label: string) => answerOnce(question.id, label, tracker.current, signedIn),
    onSuccess: (reply) => { if (reply.isCorrect) playCorrect(); void queryClient.invalidateQueries({ queryKey: ['progress'] }); },
    onSettled: () => { busy.current = false; },
  });
  const send = (label: string) => { if (busy.current) return; busy.current = true; primeSound(); setPicked(label); answer.mutate(label); };
  const result: Reply | undefined = answer.data;
  const stuck = answer.isError && tracker.current.uncertain;
  return <div className="space-y-3 card p-5"><p className="text-xs font-medium text-faint">Question {number}</p><QuestionBody text={question.questionEn} size="md" /><div className="space-y-2">{question.options.map((option) => <OptionButton key={option.label} label={option.label} text={option.textEn} state={result ? (option.label === result.correctOptionId ? 'correct' : option.label === picked ? 'wrong' : 'muted') : option.label === picked && answer.isPending ? 'picked' : 'idle'} disabled={Boolean(result) || answer.isPending || stuck} onClick={() => send(option.label)} />)}</div>{answer.isError && <p role="alert" className="text-sm text-bad">Could not check the answer. {stuck && picked ? <button type="button" onClick={() => send(picked)} className="font-medium text-pen underline">Try again</button> : 'Please try again.'}</p>}{result && <p role="status" className="rounded-lg bg-chip p-3 text-sm"><strong>{result.isCorrect ? 'Correct.' : `Not quite. The answer is ${result.correctOptionId}.`}</strong> {result.explanationEn}{result.repeat ? ' You have answered this before, so it earns no extra points.' : ''}</p>}</div>;
}
