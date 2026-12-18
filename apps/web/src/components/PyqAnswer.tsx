import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ApiError, apiRequest } from '../lib/api';
import { formatMarks, isSignedIn } from '../lib/progress';
import { formatQuestion, oneLine } from '../lib/questionText';
import { AnswerKeyNote } from './AnswerKeyNote';
import { OptionButton } from './OptionButton';
import { QuestionBody } from './QuestionBody';
import { playCorrect, primeSound } from '../lib/sound';
import { EnglishTag, useLanguage } from '../lib/useLanguage';
import { pick } from '../lib/language';

export type AnswerableQuestion = { id: string; questionEn: string; questionHi?: string | null; options: { id: string; label: string; textEn: string; textHi?: string | null }[]; paper?: { answerKeyKind?: string } };
export type Mode = 'PYQ' | 'PRACTICE';
export type Reply = { isCorrect: boolean; outcome: 'correct' | 'wrong' | 'skipped' | 'unscored'; points: number; repeat?: boolean; correctOptionId: string | null; explanationEn?: string | null; explanationHi?: string | null };

/** Sends one answer (or a skip, with a null option). Signed-in answers are saved and scored; others are only checked. */
export async function submitAnswer(questionId: string, selectedOptionId: string | null, mode: Mode): Promise<Reply> {
  const body = JSON.stringify({ pyqQuestionId: questionId, selectedOptionId, mode });
  if (isSignedIn()) {
    try { return (await apiRequest<Reply>('/practice/attempts', { method: 'POST', body })).data; } catch (error) { if (!(error instanceof ApiError) || error.status !== 401) throw error; }
  }
  return (await apiRequest<Reply>('/practice/check', { method: 'POST', body })).data;
}

const scoreLine = (reply: Reply, mode: Mode) => {
  if (reply.outcome === 'unscored') return null;
  if (reply.repeat) return 'repeat, no marks';
  return mode === 'PYQ' ? `${formatMarks(reply.points)} ${Math.abs(reply.points) === 1 ? 'mark' : 'marks'}` : `${reply.points} ${reply.points === 1 ? 'point' : 'points'}`;
};

/**
 * One past question the student answers. Tapping an option checks it at once: the right option is marked, the score for the
 * attempt and the explanation appear, and `children` (for example a Next button) follow. PYQ mode scores by the exam's marking,
 * practice mode gives 1 point for a right answer and 0 otherwise. `onSkip` adds a Skip button that records a skip.
 */
export function PyqAnswer({ question, mode = 'PRACTICE', submit, onAnswered, onSkip, children }: { question: AnswerableQuestion; mode?: Mode; submit?: (selectedOptionId: string | null) => Promise<Reply>; onAnswered?: (reply: Reply) => void; onSkip?: (reply: Reply) => void; children?: React.ReactNode }) {
  const client = useQueryClient();
  const { language } = useLanguage();
  const stem = pick(language, question.questionEn, question.questionHi);
  const [picked, setPicked] = useState<string>();
  const done = () => { void client.invalidateQueries({ queryKey: ['progress'] }); void client.invalidateQueries({ queryKey: ['practice-stats'] }); void client.invalidateQueries({ queryKey: ['practice-attempts'] }); };
  const check = useMutation({ mutationFn: (id: string) => (submit ? submit(id) : submitAnswer(question.id, id, mode)), onMutate: (id) => setPicked(id), onSuccess: (reply) => { done(); if (reply.outcome === 'correct') playCorrect(); onAnswered?.(reply); } });
  const skip = useMutation({ mutationFn: () => (submit ? submit(null) : submitAnswer(question.id, null, mode)), onSuccess: (reply) => { done(); onSkip?.(reply); } });
  const result = check.data;
  const explanation = result ? pick(language, result.explanationEn, result.explanationHi) : null;
  const stateOf = (id: string) => {
    if (!result) return picked === id ? 'picked' : 'idle';
    if (result.correctOptionId) return id === result.correctOptionId ? 'correct' : id === picked ? 'wrong' : 'muted';
    return id === picked ? 'picked' : 'muted';
  };
  const correctLabel = question.options.find((option) => option.id === result?.correctOptionId)?.label;
  const score = result && scoreLine(result, mode);
  return <div className="space-y-5">
    <QuestionBody text={stem.text} heading="h1" lang={stem.lang} />{stem.fellBack && <p className="text-xs text-slate-500"><EnglishTag /></p>}
    <div className="space-y-2" role="group" aria-label="Answer options">
      {question.options.map((option) => { const text = pick(language, option.textEn, option.textHi); return <OptionButton key={option.id} label={option.label} text={oneLine(text.text)} lang={text.lang} fellBack={text.fellBack} state={stateOf(option.id)} disabled={Boolean(result) || check.isPending || skip.isPending} onClick={() => { primeSound(); check.mutate(option.id); }} />; })}
    </div>
    {check.isError || skip.isError ? <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-700">Could not save your answer. Select an option to try again.</p> : null}
    {!result && onSkip && <button type="button" disabled={check.isPending || skip.isPending} onClick={() => skip.mutate()} className="btn-ghost w-full sm:w-auto">Skip this question</button>}
    {result && <div role="status" className="card space-y-2 p-5">
      <p className="font-semibold">{!result.correctOptionId ? 'No answer key is published for this question yet.' : result.isCorrect ? 'Correct.' : `Not quite. The correct answer is ${correctLabel}.`}{score && <span className={`ml-2 rounded-full px-2.5 py-0.5 text-sm ${result.points > 0 ? 'bg-ok-soft text-ok' : result.points < 0 ? 'bg-bad-soft text-bad' : 'bg-paper text-slate-700'}`}>{score}</span>}</p>
      {!isSignedIn() && <p className="text-sm text-slate-600"><Link to={`/login?next=${encodeURIComponent(location.pathname + location.search)}`} className="font-medium text-pen underline">Sign in</Link> or <Link to="/signup" className="font-medium text-pen underline">create an account</Link> to save your score and streak.</p>}
      {explanation?.text && <p lang={explanation.lang} className="whitespace-pre-line text-slate-700">{formatQuestion(explanation.text)}{explanation.fellBack && <EnglishTag />}</p>}
      <AnswerKeyNote kind={question.paper?.answerKeyKind} />
    </div>}
    {result && children}
  </div>;
}
