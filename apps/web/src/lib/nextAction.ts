import { dayMonthYear } from './editions';

/** A subject needs at least this many scored answers (right or wrong) before it can be called weakest. */
export const MIN_SCORED_ANSWERS = 5;
/** A subject is weak when strictly fewer than this share of its scored answers are right. */
export const WEAK_BELOW_PERCENT = 60;
export const SET_SIZE = 10;

export type SubjectTally = { subject: string; correct: number; wrong: number };
export type NextActionInput = {
  signedIn: boolean;
  /** Present only when the student's progress loaded. */
  progress?: { totals: { attempted: number }; bySubject: SubjectTally[] };
  /** The subject list, used only to turn a subject name into its id. */
  subjects?: { id: string; nameEn: string }[];
  latestEdition?: { paper: string; paperName: string; date: string };
};
export type NextAction = { rule: 'weak-subject' | 'latest-edition' | 'first-set' | 'patterns'; title: string; reason: string; button: string; to: string };

const scored = (row: SubjectTally) => row.correct + row.wrong;
/** Strictly below the threshold, worked out from the counts, so a rounded 60% is never mistaken for 59%. */
export const isWeak = (row: SubjectTally) => scored(row) >= MIN_SCORED_ANSWERS && row.correct * 100 < WEAK_BELOW_PERCENT * scored(row);

/** The weakest subject: lowest share right, then the one with more answers, then alphabetical so the result never flickers. "Unclassified" cannot be practised by subject. */
export function weakestSubject(rows: SubjectTally[]): SubjectTally | undefined {
  return rows.filter((row) => row.subject !== 'Unclassified' && isWeak(row)).sort((a, b) => a.correct * scored(b) - b.correct * scored(a) || scored(b) - scored(a) || a.subject.localeCompare(b.subject))[0];
}

/**
 * Picks the one thing to suggest on the home page. Fixed rules, first match wins, and the reason always states the numbers the rule used:
 * 1. a weak subject, 2. the latest daily edition, 3. a first practice set (signed in, nothing answered yet), 4. how current affairs is asked.
 * Nothing here is learned or scored by a model.
 */
/** The practice set for one subject: its id is used only when exactly one subject has that name, otherwise a mixed set. */
export function practiceSubjectPath(subjects: { id: string; nameEn: string }[] | undefined, subject: string): string {
  const matches = subjects?.filter((s) => s.nameEn === subject) ?? [];
  const base = `/practice?source=MIXED&count=${SET_SIZE}`;
  return matches.length === 1 ? `${base}&subjectId=${matches[0]!.id}` : base;
}

export function chooseNextAction({ signedIn, progress, subjects, latestEdition }: NextActionInput): NextAction {
  const weak = signedIn && progress ? weakestSubject(progress.bySubject) : undefined;
  if (weak) {
    return {
      rule: 'weak-subject', title: `Practise ${weak.subject}`,
      reason: `You answered ${weak.correct} of ${scored(weak)} ${weak.subject} questions correctly. A short set will help.`,
      button: `Practise ${SET_SIZE} questions`, to: practiceSubjectPath(subjects, weak.subject),
    };
  }
  if (latestEdition) {
    return { rule: 'latest-edition', title: 'Read the latest edition', reason: `${latestEdition.paperName}, ${dayMonthYear(latestEdition.date)} is the newest daily brief.`, button: 'Open the daily brief', to: `/news/edition/${latestEdition.paper}/${latestEdition.date}` };
  }
  if (signedIn && progress && progress.totals.attempted === 0) {
    return { rule: 'first-set', title: `Try a ${SET_SIZE}-question mixed set`, reason: 'You have not answered any questions yet. A short mixed set shows where you stand.', button: 'Start a practice set', to: `/practice?source=MIXED&count=${SET_SIZE}` };
  }
  return { rule: 'patterns', title: 'See how current affairs is asked', reason: 'Past papers show which kinds of current affairs UPPCS asks about, and in which styles.', button: 'See the pattern', to: '/patterns' };
}
