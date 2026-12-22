/** Numbered or lettered item markers: "1.", "a)", "(B)", "II." at the start of a word. */
const MARKER = /(?<![^\s])(?:\((?:[A-Za-z]|\d{1,2}|[ivxIVX]{2,4})\)|(?:[A-Za-z]|\d{1,2}|[ivxIVX]{2,4})[.)])\s*(?=\S)/g;

/**
 * A match-the-following or chronology question is useless without the items it talks about. AI drafts sometimes keep only the
 * instruction ("Match the Antarctic species with their IUCN status:") and lose the lists. Returns a reason, or null when the text is fine.
 */
export function incompleteQuestionReason(question: { format: string; questionEn: string }): string | null {
  const items = (question.questionEn.match(MARKER) ?? []).length;
  if (question.format === 'MATCH_FOLLOWING' && items < 2) return 'Match question without the lists to match';
  if (question.format === 'CHRONOLOGY' && items < 2) return 'Chronology question without the events to arrange';
  return null;
}
