/** Student-facing disclosure for how far a PYQ answer key can be trusted. FINAL and NONE show nothing. */
export type AnswerKeyKind = 'PROVISIONAL' | 'FINAL' | 'UNOFFICIAL' | 'NONE';

export function answerKeyLabel(kind: string | null | undefined): string | undefined {
  if (kind === 'UNOFFICIAL') return 'Unofficial answer key (not verified against UPPSC)';
  if (kind === 'PROVISIONAL') return 'Provisional key';
  if (kind === 'AI_DRAFTED') return 'AI-drafted question, checked by our editors before it was published';
  return undefined;
}
