/** The admin user list and one-account summary responses (GET /admin/users, GET /admin/users/:id/summary). */
export type UserRow = {
  id: string; name: string; email: string; emailMasked: boolean; role: 'STUDENT' | 'ADMIN'; createdAt: string;
  answers: { pyq: number; currentAffairs: number }; bookmarks: { pyq: number; articles: number }; lastAnsweredAt: string | null;
};
export type UsersPage = { data: UserRow[]; meta: { total: number; limit: number; nextCursor: string | null } };
type Tally = { attempted: number; correct: number; wrong: number; skipped: number; unscored: number; points: number; accuracy: number };
export type UserSummary = {
  user: { id: string; name: string; email: string; role: string; createdAt: string };
  answers: UserRow['answers']; bookmarks: UserRow['bookmarks']; lastAnsweredAt: string | null;
  progress: { totals: Tally; repeats: number; pyq: Tally; practice: Tally; streak: { current: number; best: number; studiedToday: boolean }; today: string; bySubject: (Tally & { subject: string })[] };
  truncated: boolean;
};

export const answerCount = (row: Pick<UserRow, 'answers'>) => row.answers.pyq + row.answers.currentAffairs;

/** "12 Dec 2026" in India time, or a plain "never". */
export const dayText = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }) : 'never');
