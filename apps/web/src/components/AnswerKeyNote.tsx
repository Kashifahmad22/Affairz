import { answerKeyLabel } from '../lib/answerKey';

/** Visible text label (not colour alone) for papers whose answer key is not final. */
export function AnswerKeyNote({ kind }: { kind?: string | null }) {
  const label = answerKeyLabel(kind);
  if (!label) return null;
  return <p data-testid="answer-key-note" className="inline-block rounded-md border border-amber-300 bg-amber-50 px-2 py-1 text-xs font-medium text-amber-900">{label}</p>;
}
