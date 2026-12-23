/** The admin question-performance responses (GET /admin/insights/questions and /questions/never-attempted) and the helpers their screen uses. */
export type Kind = 'pyq' | 'practice';
export type View = 'missed' | 'worth-checking' | 'attempts' | 'never';
export const KINDS: readonly { key: Kind; label: string }[] = [{ key: 'pyq', label: 'Previous-year questions' }, { key: 'practice', label: 'Current-affairs practice questions' }];
export const VIEWS: readonly { key: View; label: string; blurb: string }[] = [
  { key: 'missed', label: 'Most missed', blurb: 'Questions with the lowest share of right answers, among those with enough answers.' },
  { key: 'worth-checking', label: 'Worth checking', blurb: 'Questions whose answers show a pattern an editor may want to look at. This is a reason to review, not a finding that the key is wrong.' },
  { key: 'attempts', label: 'Most answered', blurb: 'Questions with the most saved answers, including ones with too few answers to show a rate.' },
  { key: 'never', label: 'Never answered', blurb: 'Published questions that no student has answered yet.' },
];

export type QuestionRow = {
  id: string; snippet: string;
  year?: number; paperName?: string; questionNumber?: number | null; subject?: string | null; // previous-year
  article?: string; position?: number;                                                       // practice
  sample?: 'ok' | 'too_few'; answersSaved?: number; students?: number; right?: number | null; wrong?: number | null; skipped?: number | null;
  accuracyPercent?: number | null; worthChecking?: boolean; mostChosenWrong?: { label: string; sharePercent: number } | null;
};
export type QuestionsData = { kind: Kind; sort?: Exclude<View, 'never'>; minScored?: number; minStudents?: number; total: number; withheldForTooFewAnswers?: number; definitions?: Record<string, string>; rows: QuestionRow[] };
export type QuestionsPage = { success: boolean; data: QuestionsData; meta?: { limit: number; nextCursor: string | null } };

export const MIN_SCORED = 20;
export const MIN_STUDENTS = 5;

const oneOf = <T extends string>(value: string | null, allowed: readonly T[], fallback: T): T => (allowed as readonly string[]).includes(value ?? '') ? (value as T) : fallback;
export const kindFromParam = (value: string | null): Kind => oneOf(value, ['pyq', 'practice'], 'pyq');
export const viewFromParam = (value: string | null): View => oneOf(value, ['missed', 'worth-checking', 'attempts', 'never'], 'missed');

export function questionsPath(kind: Kind, view: View, cursor: string): string {
  const params = new URLSearchParams({ kind, limit: '50' });
  if (view !== 'never') params.set('sort', view);
  if (cursor) params.set('cursor', cursor);
  return `/admin/insights/questions${view === 'never' ? '/never-attempted' : ''}?${params}`;
}

/** What to call a question: "2023, Paper I, question 7", or "Article headline, question 2" for a practice question. */
export function rowName(row: QuestionRow): string {
  if (row.article !== undefined) return `${row.article}, question ${row.position}`;
  return `${row.year}, ${row.paperName}${row.questionNumber == null ? '' : `, question ${row.questionNumber}`}`;
}
