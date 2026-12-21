/**
 * The one subject a current-affairs answer counts toward when its article has several tags: the alphabetically first
 * subject name (case-insensitive), ties broken by the smaller subject id. A fixed rule, so the same answer always lands
 * under the same subject whatever order the tags were stored or returned in. An article with no tags has none.
 */
type Tag = { subject: { id: string; nameEn: string } };
const byRule = (a: Tag, b: Tag) => a.subject.nameEn.toLowerCase().localeCompare(b.subject.nameEn.toLowerCase(), 'en') || (a.subject.id < b.subject.id ? -1 : a.subject.id > b.subject.id ? 1 : 0);

export function primarySubject(tags: Tag[]): { nameEn: string } | null {
  const first = [...tags].sort(byRule)[0];
  return first ? { nameEn: first.subject.nameEn } : null;
}

/** The same tags in the rule's order, so the first one is always the subject the article counts toward. The set of tags is unchanged. */
export const orderedSubjects = <T extends Tag>(tags: T[]): T[] => [...tags].sort(byRule);

/** An article with its `subjects` in the rule's order. Used on every student response that lists an article's subjects. */
export const withOrderedSubjects = <T extends { subjects: Tag[] }>(article: T): T => ({ ...article, subjects: orderedSubjects(article.subjects) });
