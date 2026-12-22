/** Reads the audit log's filters from a query string. Everything is checked: only plain values pass, so a filter cannot carry anything but an id, a code or a date. */
export type AuditFilters = { action?: string; actorId?: string; entityType?: string; entityId?: string; from?: Date; to?: Date };

const PLAIN = /^[A-Za-z0-9_.:-]{1,64}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

function day(raw: string): Date | null {
  if (!DAY.test(raw)) return null;
  const date = new Date(`${raw}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== raw ? null : date;
}

/** `to` is a whole day: the range runs up to the next midnight (UTC), so "to=2026-12-22" includes everything on the 22nd. */
export function parseAuditFilters(query: Record<string, unknown>): AuditFilters | { error: string } {
  const out: AuditFilters = {};
  const text = (key: string): string | undefined | { error: string } => {
    const raw = query[key];
    if (raw === undefined) return undefined;
    if (typeof raw !== 'string') return { error: `${key} must be given once` };
    const value = raw.trim();
    return value === '' ? undefined : value;
  };
  for (const key of ['action', 'entityType', 'entityId'] as const) {
    const value = text(key);
    if (value === undefined) continue;
    if (typeof value === 'object') return value;
    if (!PLAIN.test(value)) return { error: `${key} can only hold letters, numbers and . _ : -` };
    out[key] = value;
  }
  const actor = text('actorId');
  if (typeof actor === 'object') return actor;
  if (actor !== undefined) { if (!UUID.test(actor)) return { error: 'actorId must be an account id' }; out.actorId = actor; }
  const from = text('from'); const to = text('to');
  if (typeof from === 'object') return from;
  if (typeof to === 'object') return to;
  const start = from === undefined ? null : day(from); const end = to === undefined ? null : day(to);
  if (from !== undefined && !start) return { error: 'from must be a date like 2026-12-01' };
  if (to !== undefined && !end) return { error: 'to must be a date like 2026-12-22' };
  if (start && end && start > end) return { error: 'from must not be after to' };
  if (start) out.from = start;
  if (end) out.to = new Date(end.getTime() + 24 * 60 * 60 * 1000);
  return out;
}
