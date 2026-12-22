/**
 * The words the admin screen shows for each figure, kept beside the code that computes it so the two cannot drift.
 * "Not collected" entries name the data that does not exist; they are never turned into numbers.
 */
export const DEFINITIONS = {
  registeredStudents: 'Accounts with the student role. Includes accounts that never used the app.',
  registrations: 'Student accounts created on each day (Indian Standard Time).',
  answeringActive: 'Students who saved at least one answer, to a PYQ or a current-affairs practice question, in the period. Students who only read are not counted, so this is not "active users".',
  answers: 'Answers saved by students each day, repeats included. PYQ answers and current-affairs practice answers are shown separately.',
  articles: 'Current-affairs articles by status. Draft = not published; In review = waiting for a reviewer; Published = verified and live; Archived = taken down.',
  pyqs: 'Previous-year questions by status, counted the same way as articles.',
  aiQuestionDrafts: 'AI-drafted practice questions added to an article and not yet published.',
  reviewQueue: 'Imported items still waiting to be approved or rejected. The oldest batch is the earliest import that still has items waiting.',
  lastImport: 'The most recent import file, with the time it was added and how many items it held.',
  editions: 'The latest daily edition on file for each newspaper, and whether it is published.',
  bookmarks: 'Items students have saved, not items they have read.',
} as const;

export type NotCollectedItem = { key: string; label: string; needs: string };

export const NOT_COLLECTED: NotCollectedItem[] = [
  { key: 'reads', label: 'Article reads and read completion', needs: 'Usage events (Phase D, needs your privacy decisions).' },
  { key: 'sessions', label: 'Session length and time spent', needs: 'Usage events with a time measure (Phase D, optional).' },
  { key: 'retention', label: 'Return visits to the app', needs: 'A last-seen record or usage events (Phase D).' },
  { key: 'errors', label: 'Error and slow-request rates', needs: 'A request or error log, which the app does not keep.' },
];
