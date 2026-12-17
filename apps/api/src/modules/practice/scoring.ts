/** How an answer to a past question is scored. Pure functions, so the rules are tested without a database. */
export type Scheme = { marksPerQuestion: number; negativeMarks: number };
export type Outcome = 'correct' | 'wrong' | 'skipped' | 'unscored';
export type Mode = 'PYQ' | 'PRACTICE';

const PENALTY = 'one-third of the marks for a wrong answer';
export const UPPCS_GS1_NOTE = `UPPCS Prelims GS Paper 1: 200 marks for 150 questions (1.33 each), ${PENALTY} (0.44), as printed on the 2025 question booklet.`;
export const UPPCS_GS2_NOTE = `UPPCS Prelims GS Paper 2: 200 marks for 100 questions (2 each), ${PENALTY} (0.67).`;

/** "GS-I", "GS 1", "gs1" -> 1; "GS-II", "GS 2", "CSAT" -> 2; anything else is unknown. */
export function paperNumber(paperCode: string | null | undefined): 1 | 2 | null {
  const code = (paperCode ?? '').trim().toLowerCase().replace(/[\s_-]+/g, '');
  if (code === 'gsi' || code === 'gs1' || code === 'paper1') return 1;
  if (code === 'gsii' || code === 'gs2' || code === 'paper2' || code === 'csat') return 2;
  return null;
}

/**
 * UPPCS Prelims marking. GS Paper 1 has 150 questions for 200 marks (1.33 each, 0.44 off for a wrong answer).
 * GS Paper 2 has 100 questions for 200 marks (2 each, 0.67 off). Other exams, and papers whose number is unknown, have no default.
 */
export function defaultScheme(examCode: string, stage: string, paperCode?: string | null): (Scheme & { markingNote: string }) | null {
  if (examCode !== 'UPPCS' || stage !== 'PRELIMS') return null;
  const paper = paperNumber(paperCode);
  if (!paper) return null;
  const marksPerQuestion = paper === 1 ? 200 / 150 : 200 / 100;
  return { marksPerQuestion, negativeMarks: marksPerQuestion / 3, markingNote: paper === 1 ? UPPCS_GS1_NOTE : UPPCS_GS2_NOTE };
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
  return round(exactPointsFor(mode, outcome, scheme));
}
/** The same marks without rounding, for adding up many answers: round the total once, never each answer (150 x 1.333333 is 199.99995, not 200). */
export function exactPointsFor(mode: Mode, outcome: Outcome, scheme: Scheme | null): number {
  if (outcome === 'skipped' || outcome === 'unscored') return 0;
  if (mode === 'PRACTICE' || !scheme) return outcome === 'correct' ? 1 : 0;
  return outcome === 'correct' ? scheme.marksPerQuestion : -scheme.negativeMarks;
}
