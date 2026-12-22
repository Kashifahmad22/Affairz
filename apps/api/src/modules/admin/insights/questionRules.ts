/** The rules that decide what the question performance list may show. Pure, so they are tested without a database. */
export const MIN_SCORED = 20;   // scored answers needed before a rate is shown (decision D14)
export const MIN_STUDENTS = 5;  // different students behind those scored answers
const LOW_RIGHT = 0.15;         // "worth checking": under this share right (D39)
const MOSTLY_WRONG = 0.5;       // ...or at least this share wrong
const ONE_OPTION = 0.8;         // ...with one wrong option holding at least this share of the wrong answers

export type QuestionCounts = { answersSaved: number; students: number; scoredStudents: number; scored: number; correct: number; skipped: number; topWrong: { label: string; n: number } | null };

/**
 * One question's figures. Counts below the minimum sample are withheld (null), never shown as a small number or a rate.
 * "Worth checking" is an invitation to review the question, never a verdict, and the most-chosen wrong option is named only then.
 */
export function questionLine(c: QuestionCounts) {
  const sample = c.scored >= MIN_SCORED && c.scoredStudents >= MIN_STUDENTS;
  if (!sample) return { sample: 'too_few' as const, answersSaved: c.answersSaved, students: c.students, right: null, wrong: null, skipped: null, accuracyPercent: null, worthChecking: false, mostChosenWrong: null };
  const wrong = c.scored - c.correct;
  const skewed = c.topWrong !== null && wrong > 0 && c.topWrong.n / wrong >= ONE_OPTION;
  const worthChecking = c.correct / c.scored < LOW_RIGHT || (wrong / c.scored >= MOSTLY_WRONG && skewed);
  return {
    sample: 'ok' as const, answersSaved: c.answersSaved, students: c.students, right: c.correct, wrong, skipped: c.skipped,
    accuracyPercent: Math.round((c.correct / c.scored) * 100), worthChecking,
    mostChosenWrong: worthChecking && c.topWrong && wrong > 0 ? { label: c.topWrong.label, sharePercent: Math.round((c.topWrong.n / wrong) * 100) } : null,
  };
}

/** Pages are an offset in an opaque token. A token that is not a whole number of 0 or more is refused. */
export const encodeCursor = (offset: number) => Buffer.from(String(offset)).toString('base64url');
export function decodeCursor(token: string | undefined): number | null {
  if (token === undefined || token === '') return 0;
  const text = Buffer.from(token, 'base64url').toString();
  return /^\d{1,7}$/.test(text) ? Number(text) : null;
}
