/** The audit log response (GET /admin/audit-log) and the plain-words helpers its screen uses. */
export type AuditEntry = {
  id: string; action: string; entityType: string; entityId: string | null; at: string;
  metadata: Record<string, unknown> | null; actor: { id: string; name: string | null } | null;
};
export type AuditPage = { data: AuditEntry[]; meta: { limit: number; nextCursor: string | null } };
export type AuditFilters = { action: string; from: string; to: string; entityId: string };

/** Every action the API records, with the words an editor would use. The order is the order of the filter list. */
export const ACTIONS: readonly { action: string; label: string }[] = [
  { action: 'news.create', label: 'Created an article' }, { action: 'news.update', label: 'Edited an article' }, { action: 'news.verify', label: 'Verified an article' },
  { action: 'news.publish', label: 'Published an article' }, { action: 'news.archive', label: 'Archived an article' },
  { action: 'news.question.delete', label: 'Deleted a practice question' }, { action: 'news.questions.delete', label: 'Deleted practice questions' },
  { action: 'news.questions.draft', label: 'Uploaded practice-question drafts' }, { action: 'news.questions.publish', label: 'Published practice-question drafts' }, { action: 'news.questions.discard', label: 'Discarded practice-question drafts' },
  { action: 'pyq.create', label: 'Created a PYQ' }, { action: 'pyq.update', label: 'Edited a PYQ' }, { action: 'pyq.verify', label: 'Verified a PYQ' },
  { action: 'pyq.publish', label: 'Published a PYQ' }, { action: 'pyq.archive', label: 'Archived a PYQ' }, { action: 'pyq.tags.apply', label: 'Applied AI tags to PYQs' },
  { action: 'import.stage', label: 'Staged an import' }, { action: 'import.item.approve', label: 'Approved an import item' }, { action: 'import.item.reject', label: 'Rejected an import item' },
  { action: 'import.batch.approve', label: 'Approved an import batch' }, { action: 'import.batch.publish', label: 'Published an import batch' },
  { action: 'mapping.create', label: 'Linked an article to a PYQ' }, { action: 'mapping.update', label: 'Changed an article-PYQ link' }, { action: 'mapping.delete', label: 'Removed an article-PYQ link' },
  { action: 'source.create', label: 'Added a source' }, { action: 'source.update', label: 'Edited a source' },
  { action: 'subject.create', label: 'Added a subject' }, { action: 'subject.update', label: 'Edited a subject' }, { action: 'topic.create', label: 'Added a topic' }, { action: 'topic.update', label: 'Edited a topic' },
  { action: 'eval.judgment.save', label: 'Saved a relevance judgment' }, { action: 'eval.run.create', label: 'Saved an evaluation run' },
  { action: 'user.disable', label: 'Disabled an account' }, { action: 'user.enable', label: 'Re-enabled an account' },
  { action: 'student.view', label: "Opened a student's details" },
];

/** The action in plain words. Opening a student says which part was opened; an action this screen does not know is shown as its code, never hidden. */
export function actionLabel(action: string, metadata?: Record<string, unknown> | null): string {
  if (action === 'student.view' && (metadata?.view === 'summary' || metadata?.view === 'answers')) return `Opened a student's ${metadata.view}`;
  return ACTIONS.find((item) => item.action === action)?.label ?? action;
}

const words = (key: string) => key.replace(/([A-Z])/g, ' $1').toLowerCase().trim();
const shortId = (value: string) => (/^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(value) ? value.slice(0, 8) : value);

/** What the record holds besides the action: fields changed, counts and codes. Nothing in it is content; ids are shortened. */
export function detailsText(metadata: Record<string, unknown> | null): string {
  if (!metadata) return '';
  const parts: string[] = [];
  for (const [key, value] of Object.entries(metadata)) {
    if (key === 'dropped' || key === 'view') continue;
    if (key === 'fields' && Array.isArray(value)) parts.push(`Changed: ${[...value].map(String).sort().join(', ')}`);
    else if (key === 'ids' && Array.isArray(value)) parts.push(`${value.length} ids`);
    else if (Array.isArray(value)) parts.push(`${words(key)} ${value.map(String).join(', ')}`);
    else if (typeof value === 'string') parts.push(`${words(key)} ${shortId(value)}`);
    else if (value !== null && value !== undefined) parts.push(`${words(key)} ${String(value)}`);
  }
  return parts.join(' · ');
}

/** "22 Dec 2026, 2:35 pm" in India time. */
export const whenText = (iso: string) => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' });

/** The list request for the chosen filters. Empty filters are left out. */
export function auditPath(filters: AuditFilters, cursor = '') {
  const params = new URLSearchParams({ limit: '50' });
  if (filters.action) params.set('action', filters.action);
  if (filters.from) params.set('from', filters.from);
  if (filters.to) params.set('to', filters.to);
  if (filters.entityId.trim()) params.set('entityId', filters.entityId.trim());
  if (cursor) params.set('cursor', cursor);
  return `/admin/audit-log?${params.toString()}`;
}
