import type { PaperFreshness } from './editionModel';
/** The admin Overview response (GET /admin/insights/overview) and the small pure helpers its screen uses. */
export type StatusCounts = { total: number; draft: number; inReview: number; published: number; archived: number };
export type Overview = {
  asOf: string; today: string; timeZone: string; weekStartsOn: string; windowDays: number;
  registrations: { totalStudents: number; inWindow: number; daily: { date: string; count: number }[] };
  answeringActive: { yesterday: number; last7Days: number; last30Days: number };
  answers: { inWindow: number; daily: { date: string; pyq: number; currentAffairs: number }[] };
  pipeline: { articles: StatusCounts; pyqs: StatusCounts; aiQuestionDrafts: number };
  reviewQueue: { pendingItems: number; oldestBatchWithPending: { addedAt: string; fileName: string | null; itemCount: number } | null };
  lastImport: { addedAt: string; fileName: string | null; itemCount: number; kind: string } | null;
  editions: { paper: string; latestEditionDate: string; publicationStatus: string }[];
  editionFreshness: PaperFreshness[];
  bookmarks: { savedInWindow: number };
  definitions: Record<string, string>;
  notCollected: { key: string; label: string; needs: string }[];
};

export const WINDOWS = [7, 30, 90] as const;
export type WindowDays = (typeof WINDOWS)[number];

const DAY_MS = 86_400_000;
const IST_OFFSET_MS = 330 * 60_000;
const istDay = (at: Date) => new Date(at.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);

/** Whole calendar days from `from` to `to`, both YYYY-MM-DD. */
export const dayDiff = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);

/** "today", "yesterday" or "N days ago", by Indian Standard Time calendar day. */
export function ageText(fromDay: string, today: string) {
  const days = dayDiff(fromDay, today);
  if (days <= 0) return 'today';
  return days === 1 ? 'yesterday' : `${days} days ago`;
}

/** The IST calendar day of an ISO instant. */
export const dayOfInstant = (iso: string) => istDay(new Date(iso));

/** "21 Dec" for a YYYY-MM-DD date. */
export const shortDay = (date: string) => new Date(`${date}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });

/** "22 Dec, 4:05 pm" in Indian Standard Time. */
export const istTime = (iso: string) => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' });

/** Reads ?section= safely: anything that is not a known section means the first one. */
export function sectionFromParam<T extends string>(value: string | null, keys: readonly T[], fallback: T): T {
  return keys.find((key) => key === value) ?? fallback;
}
