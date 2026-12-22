import { createHash } from 'node:crypto';
import { z } from 'zod';
import { hasIndicScript } from '../../lib/language';

const english = (max: number) => z.string().trim().min(1).max(max).refine((text) => !hasIndicScript(text), { message: 'English text must not contain Hindi script' });

/**
 * The daily-edition extras that are not articles. Everything here is the author's own wording (never newspaper text) and is AI-drafted until a person
 * publishes the import batch. `headline` fields name an article of the same document (matched on headlineEn) so the page can link to it.
 */
export const editionBriefSchema = z.object({
  /** Calendar date of the edition, YYYY-MM-DD. Articles of the same document carry this date as publishedAt. */
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => { const d = new Date(`${value}T00:00:00Z`); return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value; }, 'Not a real calendar date'),
  editionLabel: english(80).optional(),
  snapshot: z.array(z.object({ line: english(320), paper: english(60), headline: english(300).optional() })).min(1).max(8),
  staticLinks: z.array(z.object({ topic: english(160), headline: english(300).optional(), staticConcepts: z.array(english(240)).min(1).max(8), pyqAngle: english(500) })).max(6).default([]),
  examTraps: z.array(z.object({ trap: english(400), correct: english(400) })).max(4).default([]),
  mains: z.array(z.object({
    marks: z.number().int().positive().max(30),
    words: z.number().int().positive().max(500),
    paper: english(60),
    questionEn: english(600),
    modelStructure: z.object({ introduction: english(500), corePoints: z.array(english(400)).min(2).max(8), upContextAndData: english(500), conclusion: english(500) }),
  })).max(3).default([]),
  recall: z.object({
    fillBlanks: z.array(z.object({ statement: english(400).refine((text) => text.includes('____'), { message: 'statement must contain ____ for the blank' }), answer: english(120) })).max(8).default([]),
    matchPairs: z.array(z.object({ left: english(160), right: english(240) })).max(8).default([]),
  }).default({ fillBlanks: [], matchPairs: [] }),
});
export type EditionBrief = z.infer<typeof editionBriefSchema>;

/** Newspapers the app offers as filters. `name` is the Source name; keys are used in URLs and query strings. */
export const PAPERS = [
  { key: 'the-hindu', name: 'The Hindu' },
  { key: 'the-indian-express', name: 'The Indian Express' },
] as const;
export type PaperKey = (typeof PAPERS)[number]['key'];
export const paperByKey = (key: unknown) => PAPERS.find((paper) => paper.key === key);
export const paperByName = (name: string) => PAPERS.find((paper) => paper.name.toLowerCase() === name.toLowerCase());

const rank = (text: string) => createHash('sha256').update(text).digest('hex');

/** The right-hand column of a match puzzle, in a stable order that is not the answer order (unless the puzzle has a single pair). */
export function shuffledRights(pairs: { right: string }[]): { text: string }[] {
  const order = pairs.map((pair, index) => ({ text: pair.right, index, key: rank(pair.right) })).sort((a, b) => a.key.localeCompare(b.key));
  if (order.length > 1 && order.every((entry, position) => entry.index === position)) order.push(order.shift()!);
  return order.map((entry) => ({ text: entry.text }));
}

/** What a student may see before asking for answers: no model structures, no blank answers, no pairing. */
export function studentBrief(brief: EditionBrief) {
  return {
    date: brief.date,
    editionLabel: brief.editionLabel ?? null,
    snapshot: brief.snapshot,
    staticLinks: brief.staticLinks,
    examTraps: brief.examTraps,
    mains: brief.mains.map(({ marks, words, paper, questionEn }, index) => ({ index, marks, words, paper, questionEn })),
    fillBlanks: brief.recall.fillBlanks.map(({ statement }, index) => ({ index, statement })),
    matchPairs: { left: brief.recall.matchPairs.map((pair) => pair.left), right: shuffledRights(brief.recall.matchPairs).map((entry) => entry.text) },
  };
}
