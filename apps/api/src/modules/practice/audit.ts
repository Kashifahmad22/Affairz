import { buildProgress, countedAttempts, marksOf, outcomeOf, type AttemptRow } from './progress';
import { round, schemeOf, type Outcome } from './scoring';

export type AuditRow = Omit<AttemptRow, 'pyqQuestion'> & {
  pyqQuestion: AttemptRow['pyqQuestion'] & { questionNumber: number | null; paper: AttemptRow['pyqQuestion']['paper'] & { id: string; paperName: string } };
};

/**
 * Everything an admin needs to check one student's marks by hand: every answer with whether it counted, the marks it earned
 * now and the number that was stored when it was saved, a per-paper working (right x marks - wrong x penalty), and what the
 * profile used to show before repeats and stale numbers were corrected.
 */
export function auditAttempts(rows: AuditRow[], offsetMinutes = 330, now: Date = new Date()) {
  const counted = countedAttempts(rows);
  const attempts = [...rows].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).map((row) => {
    const isCounted = counted.has(row.id);
    const marks = isCounted ? round(marksOf(row)) : 0;
    return {
      id: row.id, at: row.createdAt, mode: row.mode, outcome: outcomeOf(row), counted: isCounted, marks, storedPoints: round(row.points), storedDiffers: round(row.points) !== marks,
      question: { id: row.pyqQuestion.id, number: row.pyqQuestion.questionNumber, year: row.pyqQuestion.paper.year, paper: row.pyqQuestion.paper.paperName },
    };
  });
  const papers = new Map<string, { paperId: string; paper: string; year: number; scheme: { marksPerQuestion: number; negativeMarks: number } | null; correct: number; wrong: number; skipped: number; unscored: number }>();
  for (const row of rows) {
    if (row.mode !== 'PYQ' || !counted.has(row.id)) continue;
    const paper = row.pyqQuestion.paper;
    const entry = papers.get(paper.id) ?? papers.set(paper.id, { paperId: paper.id, paper: paper.paperName, year: paper.year, scheme: schemeOf({ marksPerQuestion: paper.marksPerQuestion ?? null, negativeMarks: paper.negativeMarks ?? null }), correct: 0, wrong: 0, skipped: 0, unscored: 0 }).get(paper.id)!;
    entry[outcomeOf(row) as Outcome]++;
  }
  const byPaper = [...papers.values()].map((entry) => {
    const m = entry.scheme?.marksPerQuestion ?? 1; const n = entry.scheme?.negativeMarks ?? 0;
    return { ...entry, workings: entry.scheme ? `${entry.correct} right x ${round(m)} - ${entry.wrong} wrong x ${round(n)}` : `${entry.correct} right x 1 (no exam scheme, practice points)`, marks: round(entry.correct * m - (entry.scheme ? entry.wrong * n : 0)) };
  }).sort((a, b) => a.year - b.year || a.paper.localeCompare(b.paper));
  const progress = buildProgress(rows, offsetMinutes, now);
  const stored = { PYQ: 0, PRACTICE: 0 };
  for (const row of rows) stored[row.mode] += row.points;
  return {
    summary: { answers: rows.length, counted: counted.size, repeats: rows.length - counted.size, pyq: progress.pyq, practice: progress.practice },
    // Added up the old way: every attempt, using the number stored with it. This is what the profile showed before the fix.
    oldProfileShowed: { pyqMarks: round(stored.PYQ), practicePoints: round(stored.PRACTICE) },
    byPaper,
    // The paper-by-paper workings must equal the profile's PYQ marks, or the math is wrong somewhere.
    consistent: round(byPaper.reduce((sum, paper) => sum + paper.marks, 0)) === progress.pyq.points,
    attempts: attempts.slice(0, 500),
  };
}
