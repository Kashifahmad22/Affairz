type Reviewable = { outcome: string; question: { id: string } };

/**
 * The two review flows at the end of a set. "Mistakes" is exactly the wrong and skipped questions. "Flagged" is what the student
 * flagged that is not already a mistake, so no question is offered in both. Both keep the order the questions were asked in.
 */
export function reviewSets<T extends Reviewable>(results: T[], flagged: string[]) {
  const isMistake = (result: T) => result.outcome === 'wrong' || result.outcome === 'skipped';
  return { mistakes: results.filter(isMistake), flagged: results.filter((result) => !isMistake(result) && flagged.includes(result.question.id)) };
}
