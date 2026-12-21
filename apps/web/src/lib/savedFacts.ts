import { facts, type Card, type StudyArticle } from './study';

/** Key facts a student added to revision. Kept on this device only. The text is stored with the fact so a card never silently shows something else. */
export type SavedFact = { articleId: string; index: number; headline: string; subject: string; text: string; savedAt: string };
export type SavedCard = Card & { changed: boolean; index: number };
export const SAVED_FACTS_LIMIT = 500;
const KEY = 'affairz_saved_facts';
export const factId = (fact: Pick<SavedFact, 'articleId' | 'index'>) => `${fact.articleId}:${fact.index}`;

const valid = (value: unknown): value is SavedFact => {
  const v = value as Partial<SavedFact> | null;
  return !!v && typeof v === 'object' && typeof v.articleId === 'string' && Number.isInteger(v.index) && typeof v.headline === 'string' && typeof v.subject === 'string' && typeof v.text === 'string' && typeof v.savedAt === 'string';
};

export function loadSavedFacts(): SavedFact[] {
  try { const raw = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown; return Array.isArray(raw) ? raw.filter(valid).slice(0, SAVED_FACTS_LIMIT) : []; } catch { return []; }
}
const store = (list: SavedFact[]): boolean => { try { localStorage.setItem(KEY, JSON.stringify(list)); return localStorage.getItem(KEY) === JSON.stringify(list); } catch { return false; } };

export type SaveResult = 'saved' | 'removed' | 'full' | 'blocked';
export function addSavedFact(fact: Omit<SavedFact, 'savedAt'>, now: Date = new Date()): SaveResult {
  const list = loadSavedFacts();
  if (list.some((entry) => factId(entry) === factId(fact))) return 'saved';
  if (list.length >= SAVED_FACTS_LIMIT) return 'full';
  return store([{ ...fact, savedAt: now.toISOString() }, ...list]) ? 'saved' : 'blocked';
}
export function removeSavedFact(fact: Pick<SavedFact, 'articleId' | 'index'>): SaveResult {
  return store(loadSavedFacts().filter((entry) => factId(entry) !== factId(fact))) ? 'removed' : 'blocked';
}
export const isFactSaved = (list: SavedFact[], fact: Pick<SavedFact, 'articleId' | 'index'>) => list.some((entry) => factId(entry) === factId(fact));

/**
 * Cards for the saved-facts deck. A card always shows the text that was saved. `changed` is true only when the article is loaded and its
 * fact at that position now reads differently (or is gone), so the card can say so and point to the article.
 */
export function savedFactCards(saved: SavedFact[], live: StudyArticle[] | undefined): SavedCard[] {
  const articles = new Map((live ?? []).map((article) => [article.id, article]));
  return saved.map((fact) => {
    const article = articles.get(fact.articleId);
    const now = article ? facts(article.importantFacts)[fact.index] : undefined;
    return { id: factId(fact), articleId: fact.articleId, front: fact.headline, back: fact.text, subject: fact.subject, changed: !!article && now !== fact.text, index: fact.index };
  });
}
