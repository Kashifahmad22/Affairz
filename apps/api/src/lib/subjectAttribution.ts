/**
 * The one subject a current-affairs answer counts toward when its article has several tags: the alphabetically first
 * subject name (case-insensitive), ties broken by the smaller subject id. A fixed rule, so the same answer always lands
 * under the same subject whatever order the tags were stored or returned in. An article with no tags has none.
 */
export function primarySubject(tags: { subject: { id: string; nameEn: string } }[]): { nameEn: string } | null {
  const first = [...tags].sort((a, b) => a.subject.nameEn.toLowerCase().localeCompare(b.subject.nameEn.toLowerCase(), 'en') || (a.subject.id < b.subject.id ? -1 : a.subject.id > b.subject.id ? 1 : 0))[0];
  return first ? { nameEn: first.subject.nameEn } : null;
}
