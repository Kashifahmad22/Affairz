/** Devanagari, Marathi, Bengali, Tamil… (U+0900–U+0DFF). English fields must contain none of these; Hindi lives in the *Hi fields. */
const INDIC = /[\u0900-\u0DFF]/;

export const hasIndicScript = (text: string | null | undefined): boolean => Boolean(text && INDIC.test(text));

/** True if any English part of a practice question contains Indic script (e.g. "Consider पुढील statements"). */
export function questionMixesLanguages(question: { questionEn: string; explanationEn: string; options: unknown }): boolean {
  if (hasIndicScript(question.questionEn) || hasIndicScript(question.explanationEn)) return true;
  return Array.isArray(question.options) && question.options.some((option) => hasIndicScript(typeof option === 'object' && option ? String((option as { textEn?: unknown }).textEn ?? '') : ''));
}
