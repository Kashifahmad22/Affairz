export type StudyArticle = { id: string; headlineEn: string; summaryEn: string; importantFacts?: unknown; publishedAt?: string; subjects: { subject: { id: string; nameEn: string } }[] };
export type Card = { id: string; articleId: string; front: string; back: string; subject: string };
export type Mark = 'known' | 'again';

export const facts = (value: unknown): string[] => (Array.isArray(value) ? value.filter((fact): fact is string => typeof fact === 'string' && fact.trim().length > 0) : []);

/** One card per key fact (headline on the front, fact on the back). An article without facts gives one card from its summary. */
export function buildCards(articles: StudyArticle[]): Card[] {
  return articles.flatMap((article) => {
    const subject = article.subjects[0]?.subject.nameEn ?? 'General';
    const list = facts(article.importantFacts);
    const backs = list.length ? list : [article.summaryEn];
    return backs.map((back, index) => ({ id: `${article.id}:${index}`, articleId: article.id, front: backs.length > 1 ? `${article.headlineEn} (${index + 1} of ${backs.length})` : article.headlineEn, back, subject }));
  });
}

/** Deck order: cards not yet marked known come first, so revision starts with what is weak or new. */
export function orderDeck(cards: Card[], marks: Record<string, Mark>, hideKnown: boolean): Card[] {
  const rank = (card: Card) => (marks[card.id] === 'known' ? 2 : marks[card.id] === 'again' ? 0 : 1);
  return cards.filter((card) => !(hideKnown && marks[card.id] === 'known')).map((card, index) => ({ card, index })).sort((a, b) => rank(a.card) - rank(b.card) || a.index - b.index).map((row) => row.card);
}

export type SubjectProgress = { subject: string; known: number; again: number; unseen: number; total: number };

/** Per subject: how many cards are known, marked for more practice, or not yet seen. Weakest subjects first (most "again", then fewest known). */
export function progressBySubject(cards: Card[], marks: Record<string, Mark>): SubjectProgress[] {
  const rows = new Map<string, SubjectProgress>();
  for (const card of cards) {
    const row = rows.get(card.subject) ?? { subject: card.subject, known: 0, again: 0, unseen: 0, total: 0 };
    const mark = marks[card.id];
    if (mark === 'known') row.known++; else if (mark === 'again') row.again++; else row.unseen++;
    row.total++; rows.set(card.subject, row);
  }
  return [...rows.values()].sort((a, b) => b.again - a.again || a.known / a.total - b.known / b.total || a.subject.localeCompare(b.subject));
}

export function groupBySubject(articles: StudyArticle[]): { subject: string; articles: StudyArticle[] }[] {
  const groups = new Map<string, StudyArticle[]>();
  for (const article of articles) { const key = article.subjects[0]?.subject.nameEn ?? 'General'; groups.set(key, [...(groups.get(key) ?? []), article]); }
  return [...groups.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([subject, list]) => ({ subject, articles: list }));
}

const KEY = 'affairz_card_marks';
export function loadMarks(): Record<string, Mark> {
  try { const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, unknown>; return Object.fromEntries(Object.entries(raw).filter(([, value]) => value === 'known' || value === 'again')) as Record<string, Mark>; } catch { return {}; }
}
export function saveMarks(marks: Record<string, Mark>) { try { localStorage.setItem(KEY, JSON.stringify(marks)); } catch { /* storage full or blocked: progress just isn't kept */ } }

/** Revision streak: days (YYYY-MM-DD, device-local) on which the student marked a card or answered a quiz question. */
export const dayKey = (date: Date = new Date()) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const shift = (key: string, days: number) => { const [y, m, d] = key.split('-').map(Number) as [number, number, number]; return dayKey(new Date(y, m - 1, d + days)); };

/** Current streak counts back from today, or from yesterday if today has no activity yet (so it isn't lost before the student studies). */
export function streakStats(days: string[], today: string = dayKey()): { current: number; best: number; studiedToday: boolean } {
  const set = new Set(days);
  let current = 0;
  for (let key = set.has(today) ? today : shift(today, -1); set.has(key); key = shift(key, -1)) current++;
  let best = 0;
  for (const day of set) { if (set.has(shift(day, -1))) continue; let length = 0; for (let key = day; set.has(key); key = shift(key, 1)) length++; best = Math.max(best, length); }
  return { current, best, studiedToday: set.has(today) };
}

const DAYS_KEY = 'affairz_study_days';
export function loadDays(): string[] {
  try { const raw = JSON.parse(localStorage.getItem(DAYS_KEY) ?? '[]'); return Array.isArray(raw) ? raw.filter((d): d is string => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)) : []; } catch { return []; }
}
export function recordStudyDay(): void {
  const days = loadDays(); const today = dayKey();
  if (days.includes(today)) return;
  try { localStorage.setItem(DAYS_KEY, JSON.stringify([...days, today].slice(-400))); } catch { /* progress just isn't kept */ }
}
