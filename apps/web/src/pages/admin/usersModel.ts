import type { Role } from '../../lib/roles';
/** The admin user list and one-account summary responses (GET /admin/users, GET /admin/users/:id/summary). */
export type UserRow = {
  id: string; name: string; email: string; emailMasked: boolean; role: Role; disabled: boolean; createdAt: string;
  answers: { pyq: number; currentAffairs: number }; bookmarks: { pyq: number; articles: number }; lastAnsweredAt: string | null;
};
export type UsersPage = { data: UserRow[]; meta: { total: number; limit: number; nextCursor: string | null } };
type Tally = { attempted: number; correct: number; wrong: number; skipped: number; unscored: number; points: number; accuracy: number };
export type UserSummary = {
  user: { id: string; name: string; email: string; role: string; createdAt: string; disabledAt: string | null };
  answers: UserRow['answers']; bookmarks: UserRow['bookmarks']; lastAnsweredAt: string | null;
  progress: { totals: Tally; repeats: number; pyq: Tally; practice: Tally; streak: { current: number; best: number; studiedToday: boolean }; today: string; bySubject: (Tally & { subject: string })[] };
  truncated: boolean;
};

export const answerCount = (row: Pick<UserRow, 'answers'>) => row.answers.pyq + row.answers.currentAffairs;

/** "12 Dec 2026" in India time, or a plain "never". */
export const dayText = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }) : 'never');

export type RoleFilter = '' | 'STUDENT' | 'ADMIN';
export const MIN_SEARCH = 3;

/** True while a typed term is too short for the API (1 or 2 characters): wait for a third instead of asking and showing an error. */
export const searchTooShort = (term: string) => term.trim().length > 0 && term.trim().length < MIN_SEARCH;

/** The list request for the chosen search, role and "never answered" filters. Empty filters are left out so the plain list is just `/admin/users`. */
export function usersPath(filters: { term: string; role: RoleFilter; neverAnswered: boolean; disabled?: boolean }, cursor = '') {
  const params = new URLSearchParams();
  if (filters.term.trim()) params.set('q', filters.term.trim());
  if (filters.role) params.set('role', filters.role);
  if (filters.neverAnswered) params.set('neverAnswered', 'true');
  if (filters.disabled) params.set('disabled', 'true');
  if (cursor) params.set('cursor', cursor);
  const text = params.toString();
  return text ? `/admin/users?${text}` : '/admin/users';
}

/** The first 8 characters of an account id, for showing; the whole id is what gets copied. */
export const shortId = (id: string) => id.slice(0, 8);

/** The reasons an admin can pick when disabling (a fixed list; the server accepts nothing else). */
export const DISABLE_REASONS: readonly { code: string; label: string }[] = [
  { code: 'SPAM', label: 'Spam' }, { code: 'ABUSE', label: 'Abuse' }, { code: 'COMPROMISED', label: 'Account may be compromised' }, { code: 'OTHER', label: 'Something else' },
];
