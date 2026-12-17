import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { ApiError, apiRequest } from '../lib/api';
import { formatQuestion, oneLine } from '../lib/questionText';
import { AnswerKeyNote } from './AnswerKeyNote';
import { OptionButton } from './OptionButton';

export type AnswerableQuestion = { id: string; questionEn: string; options: { id: string; label: string; textEn: string }[]; paper: { answerKeyKind?: string } };
type Reply = { isCorrect: boolean; correctOptionId: string | null; explanationEn?: string | null };

/**
 * One past question the student answers. Tapping an option checks it at once: the right option is marked,
 * the explanation appears, and `children` (for example a Next button) are shown. Signed-in students' answers
 * are saved to their stats; everyone else is checked without saving.
 */
export function PyqAnswer({ question, onAnswered, children }: { question: AnswerableQuestion; onAnswered?: () => void; children?: React.ReactNode }) {
  const [picked, setPicked] = useState<string>();
  const check = useMutation({
    mutationFn: async (selectedOptionId: string) => {
      const body = JSON.stringify({ pyqQuestionId: question.id, selectedOptionId });
      if (localStorage.getItem('affairz_token')) {
        try { return (await apiRequest<Reply>('/practice/attempts', { method: 'POST', body })).data; } catch (error) { if (!(error instanceof ApiError) || error.status !== 401) throw error; }
      }
      return (await apiRequest<Reply>('/practice/check', { method: 'POST', body })).data;
    },
    onMutate: (id) => setPicked(id),
    onSuccess: () => onAnswered?.(),
  });
  const result = check.data;
  const stateOf = (id: string) => {
    if (!result) return picked === id ? 'picked' : 'idle';
    if (result.correctOptionId) return id === result.correctOptionId ? 'correct' : id === picked ? 'wrong' : 'muted';
    return id === picked ? 'picked' : 'muted';
  };
  const correctLabel = question.options.find((option) => option.id === result?.correctOptionId)?.label;
  return <div className="space-y-5">
    <h1 className="whitespace-pre-line font-sans text-lg font-medium leading-relaxed tracking-normal md:text-xl">{formatQuestion(question.questionEn)}</h1>
    <div className="space-y-2" role="group" aria-label="Answer options">
      {question.options.map((option) => <OptionButton key={option.id} label={option.label} text={oneLine(option.textEn)} state={stateOf(option.id)} disabled={Boolean(result) || check.isPending} onClick={() => check.mutate(option.id)} />)}
    </div>
    {check.isError && <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-700">Could not check your answer. Select an option to try again.</p>}
    {result && <div role="status" className="card space-y-2 p-5">
      <p className="font-semibold">{!result.correctOptionId ? 'No answer key is published for this question yet.' : result.isCorrect ? 'Correct.' : `Not quite. The correct answer is ${correctLabel}.`}</p>
      {result.explanationEn && <p className="whitespace-pre-line text-slate-700">{formatQuestion(result.explanationEn)}</p>}
      <AnswerKeyNote kind={question.paper.answerKeyKind} />
    </div>}
    {result && children}
  </div>;
}
