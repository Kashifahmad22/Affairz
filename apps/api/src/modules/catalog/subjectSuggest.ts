import { SUBJECTS } from './taxonomy';

export interface Suggestion { subjectName: string; score: number; confident: boolean; runnerUp?: { subjectName: string; score: number } }

/** Confident means a strong score and at least double the runner-up; only confident suggestions are used for bulk approval. */
const CONFIDENT_SCORE = 4;

const norm = (text: string) => ` ${text.toLowerCase().replace(/\s+/g, ' ')} `;

/** Keyword-count suggestion for the subject of one question. Deterministic and offline; it is a hint for the reviewer, never a final tag.
 *  Returns null when nothing matches or two subjects are tied, so unclear questions stay for a person. */
export function suggestSubject(texts: string[]): Suggestion | null {
  const haystack = norm(texts.join(' '));
  const scored = SUBJECTS.map((subject) => {
    let score = 0;
    for (const keyword of subject.keywords) {
      const needle = keyword.endsWith(' ') ? ` ${keyword}` : keyword;
      let from = 0; let at: number;
      while ((at = haystack.indexOf(needle, from)) !== -1) { score += keyword.length > 5 ? 2 : 1; from = at + needle.length; }
    }
    return { subjectName: subject.nameEn, score };
  }).filter((entry) => entry.score > 0).sort((a, b) => b.score - a.score);
  if (!scored.length) return null;
  const [best, second] = scored;
  if (second && second.score === best.score) return null;
  return { ...best, confident: best.score >= CONFIDENT_SCORE && (!second || best.score >= second.score * 2), runnerUp: second };
}
