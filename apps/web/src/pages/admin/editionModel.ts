/** Whether each paper has a PUBLISHED daily edition for today (India time). Shown on System and Overview; the API decides, the screen only words it. */
export type PaperFreshness = { paper: string; latestPublishedDate: string | null; state: 'today' | 'behind' | 'none'; daysBehind: number | null };

const day = (date: string) => new Date(`${date}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });

export function freshnessText(f: PaperFreshness): string {
  if (f.state === 'today') return 'Published for today';
  if (f.state === 'none' || !f.latestPublishedDate) return 'No edition has been published yet';
  const days = f.daysBehind ?? 1;
  return `${days === 1 ? "Today's edition is not published yet" : `No edition published for ${days} days`}. Latest published: ${day(f.latestPublishedDate)}`;
}

/** Worth the owner's attention: nothing published at all, or two or more days without one. A single day behind is normal early in the morning. */
export const freshnessNeedsAttention = (f: PaperFreshness) => f.state === 'none' || (f.daysBehind ?? 0) >= 2;
