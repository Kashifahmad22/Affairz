import { prisma } from '../../../lib/prisma';
import { istDate } from './window';

/** Whether a paper's newest PUBLISHED daily edition is for today (India time). `behind` counts whole days; an edition dated in the future counts as today. */
export type Freshness = { state: 'today' | 'behind' | 'none'; daysBehind: number | null };

const DAY_MS = 86_400_000;

export function editionFreshness(latestPublishedDate: string | null, today: string): Freshness {
  if (!latestPublishedDate) return { state: 'none', daysBehind: null };
  const days = Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${latestPublishedDate}T00:00:00Z`)) / DAY_MS);
  return days <= 0 ? { state: 'today', daysBehind: 0 } : { state: 'behind', daysBehind: days };
}

export type PaperFreshness = { paper: string; latestPublishedDate: string | null } & Freshness;

/** One row per paper that has any edition: its newest published edition date and whether it is for today. Drafts and archived editions do not count. */
export async function editionFreshnessByPaper(now: Date): Promise<PaperFreshness[]> {
  const today = istDate(now);
  const [papers, published] = await Promise.all([
    prisma.dailyEdition.findMany({ distinct: ['sourceId'], orderBy: { sourceId: 'asc' }, select: { sourceId: true, source: { select: { name: true } } } }),
    prisma.dailyEdition.findMany({ where: { publicationStatus: 'PUBLISHED' }, distinct: ['sourceId'], orderBy: [{ sourceId: 'asc' }, { editionDate: 'desc' }], select: { sourceId: true, editionDate: true } }),
  ]);
  const latest = new Map(published.map((row) => [row.sourceId, row.editionDate.toISOString().slice(0, 10)]));
  return papers
    .map((paper) => { const date = latest.get(paper.sourceId) ?? null; return { paper: paper.source.name, latestPublishedDate: date, ...editionFreshness(date, today) }; })
    .sort((a, b) => a.paper.localeCompare(b.paper));
}
