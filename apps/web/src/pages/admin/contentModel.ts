import type { StatusCounts } from './overviewModel';

/** The admin Content overview response (GET /admin/insights/content) and the small helpers its screen uses. */
export type CoverageRow = { subject: string; topics: number; topicsWithoutPyq: number; livePyqs: number; livePracticeQuestions: number; liveArticles: number };
export type MixRow = { name: string; n: number };
export type Content = {
  asOf: string; today: string; timeZone: string;
  coverage: CoverageRow[];
  mapping: { liveArticles: number; articlesWithoutLink: number; livePyqs: number; pyqsWithoutLink: number };
  sourceMix: { liveArticles: number; aiDrafted: number; bySource: MixRow[]; byKind: MixRow[] };
  funnel: { articles: StatusCounts; pyqs: StatusCounts };
  drafts: { staleAfterDays: number; aiArticles: { total: number; waitingAWhile: number }; aiQuestions: { total: number; waitingAWhile: number } };
  topSaved: { articles: { headline: string; saves: number }[]; pyqs: { year: number; paperName: string; questionNumber: number | null; snippet: string; saves: number }[] };
  mappingQuality: { latestRuns: { kind: 'LINKING' | 'BACKTEST'; method: string; ranAt: string; metrics: { key: string; value: number }[] }[]; judgments: { high: number; medium: number; low: number; notRelated: number; total: number } };
  definitions: Record<string, string>;
  notCollected: { key: string; label: string; needs: string }[];
};

/** "3 of 40", or "none" when the whole is empty, so a zero total is never read as a percentage. */
export const ofText = (part: number, whole: number) => (whole === 0 ? 'none yet' : `${part} of ${whole}`);

/** "2023, Paper I, question 7" for a saved question; the number is left out when the paper does not record one. */
export const questionLabel = (q: { year: number; paperName: string; questionNumber: number | null }) => `${q.year}, ${q.paperName}${q.questionNumber === null ? '' : `, question ${q.questionNumber}`}`;

/** A metric key such as "recall_at_5" as words. */
export const metricLabel = (key: string) => key.replace(/[_-]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase();
