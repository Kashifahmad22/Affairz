import * as React from 'react';
import { PyqAnswer, type AnswerableQuestion, type Reply } from '../PyqAnswer';
import { checkOnly } from '../../lib/practiceSession';
import { SHORTCUT_HINT } from '../../lib/shortcuts';

export type ReviewItem = { kind: 'PYQ' | 'CA'; question: AnswerableQuestion };

/**
 * A second go at a group of questions from this set (the mistakes, or the ones the student flagged). They are already in memory; each is answered again
 * through the normal answer component, so the right option is shown only in the reply to the new answer. Nothing here is saved or scored.
 */
export function ReviewPass({ items, onDone, onResult, label = 'Review mistakes' }: { items: ReviewItem[]; onDone: () => void; onResult?: (item: ReviewItem, reply: Reply) => void; label?: string }) {
  const [index, setIndex] = React.useState(0);
  const [right, setRight] = React.useState(0);
  const heading = React.useRef<HTMLHeadingElement>(null);
  const finished = index >= items.length;
  React.useEffect(() => { if (finished) heading.current?.focus(); }, [finished]);
  if (finished) return <section className="card space-y-4 p-6 text-center"><h1 ref={heading} tabIndex={-1} className="text-2xl outline-none md:text-3xl">Review finished</h1><p className="text-muted">You got {right} of {items.length} right this time. Review answers are not saved and earn no points.</p><button type="button" onClick={onDone} className="btn-primary">Back to your results</button></section>;
  const item = items[index]!;
  const last = index + 1 >= items.length;
  return <section aria-label={label} className="space-y-5">
    <div className="flex items-center justify-between gap-3 text-sm"><span className="font-semibold text-pen">Review {index + 1} of {items.length}</span><button type="button" onClick={onDone} className="min-h-[44px] text-muted underline">Stop reviewing</button></div>
    <p className="text-sm text-muted">Answer again. Review answers are not saved and earn no points.</p>
    <PyqAnswer key={item.question.id} question={item.question} mode="PRACTICE" shortcuts showScore={false} submit={(optionId) => checkOnly(item.kind, item.question.id, optionId)} onAnswered={(reply) => { if (reply.outcome === 'correct') setRight((n) => n + 1); onResult?.(item, reply); }}>
      <button type="button" data-next onClick={() => setIndex(index + 1)} className="btn-primary w-full sm:w-auto">{last ? 'Finish review' : 'Next question'}</button>
    </PyqAnswer>
    <p className="text-sm text-muted">{SHORTCUT_HINT}</p>
  </section>;
}
