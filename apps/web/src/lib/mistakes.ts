import type { AnswerableQuestion } from '../components/PyqAnswer';

export type MistakeItem = {
  kind: 'PYQ' | 'CA'; outcome: 'wrong' | 'skipped'; lastAttemptAt: string; wrongCount: number; attemptCount: number;
  question: AnswerableQuestion & { subject?: string | null; article?: { id: string; headlineEn: string } | null };
};
export type MistakePage = { total: number; items: MistakeItem[]; nextCursor: string | null; truncated: boolean };
export type MistakeFilters = { kind: '' | 'PYQ' | 'CA'; outcome: '' | 'wrong' | 'skipped'; subjectId: string };

/** How many questions one "Revise these" pass asks. */
export const REVISE_COUNT = 10;
const KEY = 'affairz_revised_mistakes';
type Cleared = Record<string, string>;
export const mistakeKey = (item: Pick<MistakeItem, 'kind'> & { question: { id: string } }) => `${item.kind}:${item.question.id}`;

export function parseFilters(params: URLSearchParams): MistakeFilters {
  const kind = params.get('kind'); const outcome = params.get('outcome'); const subjectId = params.get('subjectId') ?? '';
  return { kind: kind === 'PYQ' || kind === 'CA' ? kind : '', outcome: outcome === 'wrong' || outcome === 'skipped' ? outcome : '', subjectId: /^[0-9a-f-]{36}$/i.test(subjectId) ? subjectId : '' };
}

export function mistakesQuery(filters: MistakeFilters, cursor?: string | null): string {
  const query = new URLSearchParams({ limit: '50' });
  if (filters.kind) query.set('kind', filters.kind);
  if (filters.outcome) query.set('outcome', filters.outcome);
  if (filters.subjectId) query.set('subjectId', filters.subjectId);
  if (cursor) query.set('cursor', cursor);
  return query.toString();
}

/** Questions the student got right in a revision pass on this device. Nothing is sent to the server. Returns {} if storage is unavailable or damaged. */
export function loadCleared(): Cleared {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) ?? '{}') as unknown;
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
    return Object.fromEntries(Object.entries(value).filter(([, at]) => typeof at === 'string' && !Number.isNaN(Date.parse(at)))) as Cleared;
  } catch { return {}; }
}

/** Remembers a right revision answer. Returns false if the browser refused to store it. */
export function markCleared(key: string, now: Date = new Date()): boolean {
  try { localStorage.setItem(KEY, JSON.stringify({ ...loadCleared(), [key]: now.toISOString() })); return true; } catch { return false; }
}

/** A cleared question stays hidden until the student saves a newer attempt (in Practice or Solve), which brings it back if it is still a mistake. */
export const isCleared = (cleared: Cleared, item: MistakeItem): boolean => { const at = cleared[mistakeKey(item)]; return !!at && Date.parse(at) > Date.parse(item.lastAttemptAt); };
export const visibleMistakes = (items: MistakeItem[], cleared: Cleared): MistakeItem[] => items.filter((item) => !isCleared(cleared, item));

/** How many open mistakes to show: with one page the exact figure is known (less what was cleared on this device); with more pages only the server total is. */
export const openMistakeCount = (page: MistakePage, cleared: Cleared): number => (page.nextCursor ? page.total : visibleMistakes(page.items, cleared).length);
