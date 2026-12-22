/** The rules that decide what the learning insights may show. Pure, so they are tested without a database. */
export const MIN_GROUP = 5; // fewer students than this in a group: the figures are withheld (decision D14)

export const BUCKETS = [
  { key: 'b1', label: '1 to 4 questions', min: 1, max: 4 },
  { key: 'b2', label: '5 to 19 questions', min: 5, max: 19 },
  { key: 'b3', label: '20 to 49 questions', min: 20, max: 49 },
  { key: 'b4', label: '50 or more questions', min: 50, max: Infinity },
] as const;

export const bucketOf = (questions: number) => BUCKETS.find((b) => questions >= b.min && questions <= b.max)?.key ?? null;

/** A count that is shown only when enough students stand behind it. */
export const shown = (students: number, value: number) => (students >= MIN_GROUP ? value : null);

/** The Monday (YYYY-MM-DD) of the India-time week that contains `at`. */
export function weekStartIst(at: Date): string {
  const local = new Date(at.getTime() + 330 * 60_000);
  const sinceMonday = (local.getUTCDay() + 6) % 7;
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() - sinceMonday)).toISOString().slice(0, 10);
}

/** Accuracy as a whole percent of scored answers, or null when nothing was scored. */
export const accuracyPercent = (correct: number, wrong: number) => (correct + wrong === 0 ? null : Math.round((correct / (correct + wrong)) * 100));

export type SubjectRow = { subject: string; students: number; correct: number; wrong: number };

/** One subject line, withheld when fewer than MIN_GROUP students answered in it. The subject name is always shown, so the gap is visible. */
export function subjectLine(row: SubjectRow) {
  const open = row.students >= MIN_GROUP;
  return { subject: row.subject, withheld: !open, students: shown(row.students, row.students), scored: shown(row.students, row.correct + row.wrong), correct: shown(row.students, row.correct), wrong: shown(row.students, row.wrong), accuracyPercent: open ? accuracyPercent(row.correct, row.wrong) : null };
}

export type CohortRow = { weekStart: string; signedUp: number; answeredLater: number };

/** One signup-week line. The current week cannot have a later week yet, and a cohort under MIN_GROUP is withheld. */
export function cohortLine(row: CohortRow, currentWeek: string) {
  if (row.weekStart >= currentWeek) return { weekStart: row.weekStart, status: 'too_recent' as const, signedUp: shown(row.signedUp, row.signedUp), answeredLater: null };
  if (row.signedUp < MIN_GROUP) return { weekStart: row.weekStart, status: 'withheld' as const, signedUp: null, answeredLater: null };
  return { weekStart: row.weekStart, status: 'ok' as const, signedUp: row.signedUp, answeredLater: row.answeredLater };
}
