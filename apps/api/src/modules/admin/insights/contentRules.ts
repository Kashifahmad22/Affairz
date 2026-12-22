/** The rules behind the Content overview. Pure, so they are tested without a database. */
export const STALE_DAYS = 14; // a draft added longer ago than this is called "waiting a while" (decision D40)
const DAY_MS = 86_400_000;
export const SNIPPET_LENGTH = 140; // admin-only text cut from a question, so a person can find it in the editor (decision D38)

/** Drafts added before this instant are "waiting a while". */
export const staleCutoff = (now: Date) => new Date(now.getTime() - STALE_DAYS * DAY_MS);

export type MixRow = { name: string; n: number };

/** The biggest `keep` groups by count (then name), with the rest folded into one line that says how many groups it holds. Empty groups are dropped. */
export function mixLines(rows: MixRow[], keep: number): MixRow[] {
  const sorted = rows.filter((row) => row.n > 0).sort((a, b) => b.n - a.n || a.name.localeCompare(b.name, 'en'));
  if (sorted.length <= keep) return sorted;
  const rest = sorted.slice(keep);
  return [...sorted.slice(0, keep), { name: `Other (${rest.length} more)`, n: rest.reduce((sum, row) => sum + row.n, 0) }];
}

export function snippet(text: string): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length <= SNIPPET_LENGTH ? flat : `${flat.slice(0, SNIPPET_LENGTH - 1)}…`;
}

/** The evaluation desk's own headline numbers: top-level finite numbers only, in key order, at most 12. Nothing nested and no text is passed on. */
export function numericScalars(metrics: unknown): { key: string; value: number }[] {
  if (!metrics || typeof metrics !== 'object' || Array.isArray(metrics)) return [];
  return Object.entries(metrics as Record<string, unknown>)
    .filter((entry): entry is [string, number] => typeof entry[1] === 'number' && Number.isFinite(entry[1]))
    .sort(([a], [b]) => a.localeCompare(b, 'en'))
    .slice(0, 12)
    .map(([key, value]) => ({ key, value }));
}
