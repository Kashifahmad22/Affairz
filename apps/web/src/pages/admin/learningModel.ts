/** The admin learning insights response (GET /admin/insights/learning) and the small helpers its screen uses. */
export type SubjectLine = { subject: string; withheld: boolean; students: number | null; scored: number | null; correct: number | null; wrong: number | null; accuracyPercent: number | null };
export type CohortLine = { weekStart: string; status: 'ok' | 'withheld' | 'too_recent'; signedUp: number | null; answeredLater: number | null };
export type Learning = {
  asOf: string; today: string; timeZone: string; windowDays: number; minGroup: number;
  modeSplit: { pyqSolve: number; pyqPractice: number; currentAffairsPractice: number };
  distribution: { studentsAnswering: number; buckets: { key: string; label: string; withheld: boolean; students: number | null }[] };
  subjectAccuracy: SubjectLine[];
  cohorts: CohortLine[];
  definitions: Record<string, string>;
};

/** "67%", or a dash when there is nothing to show. */
export const percentText = (value: number | null) => (value === null ? '–' : `${value}%`);

/** What to print for a cohort week: the counts when shown, otherwise the plain reason. */
export function cohortCells(line: CohortLine, minGroup: number): { signedUp: string; answeredLater: string; share: string } {
  if (line.status === 'withheld') return { signedUp: `Fewer than ${minGroup}`, answeredLater: 'Not shown', share: 'Not shown' };
  if (line.status === 'too_recent') return { signedUp: String(line.signedUp ?? '–'), answeredLater: 'Too early', share: 'Too early' };
  const signed = line.signedUp ?? 0; const later = line.answeredLater ?? 0;
  return { signedUp: String(signed), answeredLater: String(later), share: signed ? `${Math.round((later / signed) * 100)}%` : '–' };
}
