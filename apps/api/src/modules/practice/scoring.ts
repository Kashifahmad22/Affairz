/** How an answer to a past question is scored. Pure functions, so the rules are tested without a database. */
export type Scheme = { marksPerQuestion: number; negativeMarks: number };
export type Outcome = 'correct' | 'wrong' | 'skipped' | 'unscored';
export type Mode = 'PYQ' | 'PRACTICE';

export const UPPCS_PRELIMS_NOTE = 'UPPCS Prelims: 200 marks for 150 questions, one-third of the marks deducted for a wrong answer (as printed on the 2025 question booklet).';

/** UPPCS Prelims, from the printed 2025 booklet: 200 marks, 150 equal-mark questions, one-third penalty. Other exams have no default. */
export function defaultScheme(examCode: string, stage: string): (Scheme & { markingNote: string }) | null {
  if (examCode !== 'UPPCS' || stage !== 'PRELIMS') return null;
  const marksPerQuestion = 200 / 150;
  return { marksPerQuestion, negativeMarks: marksPerQuestion / 3, markingNote: UPPCS_PRELIMS_NOTE };
}

export function schemeOf(paper: { marksPerQuestion: number | null; negativeMarks: number | null }): Scheme | null {
  return paper.marksPerQuestion !== null && paper.marksPerQuestion > 0 ? { marksPerQuestion: paper.marksPerQuestion, negativeMarks: Math.max(paper.negativeMarks ?? 0, 0) } : null;
}

export const round = (value: number) => Math.round(value * 1000000) / 1000000;

/**
 * PYQ mode follows the examination's own marking: the question's marks for a right answer, the penalty for a wrong one,
 * nothing for a skip. Without a known scheme it falls back to practice points. Practice mode is 1 for right and 0 otherwise.
 * An answer that cannot be judged (no answer key) never scores.
 */
export function pointsFor(mode: Mode, outcome: Outcome, scheme: Scheme | null): number {
  if (outcome === 'skipped' || outcome === 'unscored') return 0;
  if (mode === 'PRACTICE' || !scheme) return outcome === 'correct' ? 1 : 0;
  return round(outcome === 'correct' ? scheme.marksPerQuestion : -scheme.negativeMarks);
}
