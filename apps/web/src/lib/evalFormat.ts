const RATE = /recall|precision|coverage|accuracy/i;

export function isRateKey(key: string): boolean { return RATE.test(key); }

export function safeText(value: unknown): string {
  if (value === null || value === undefined) return '—';
  if (typeof value === 'string') return value;
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '—';
  if (typeof value === 'boolean') return String(value);
  try { return JSON.stringify(value) ?? '—'; } catch { return '[unprintable]'; }
}

const COUNT = /^(articles_evaluated|candidates|positives|year|n|count|total)$|_count$|_evaluated$/i;
const MAX_SANE = 1e9;

export function isCountKey(key: string): boolean { return COUNT.test(key); }

export function formatMetric(key: string, value: unknown): string {
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || Math.abs(value) > MAX_SANE) return '—';
    if (isRateKey(key)) return `${(value * 100).toFixed(1)}%`;
    if (isCountKey(key) && Number.isInteger(value)) return String(value);
    return value.toFixed(3);
  }
  return safeText(value);
}

export type YearRow = Record<string, unknown>;

export function yearRows(metrics: unknown): YearRow[] {
  const years = (metrics as { years?: unknown } | undefined)?.years;
  if (!Array.isArray(years)) return [];
  return years.filter((row): row is YearRow => typeof row === 'object' && row !== null && !Array.isArray(row));
}

export function missColumns(misses: { detail: unknown }[]): string[] {
  const columns: string[] = [];
  for (const miss of misses) {
    if (typeof miss.detail !== 'object' || miss.detail === null || Array.isArray(miss.detail)) continue;
    for (const key of Object.keys(miss.detail)) if (!columns.includes(key)) columns.push(key);
  }
  return columns;
}

export const MISS_CAP = 200;
export const YEAR_COLUMNS = ['year', 'stage', 'status', 'candidates', 'positives', 'precision@5', 'precision@10', 'coverage@10', 'auc'] as const;
const YEAR_PLAIN = new Set(['year', 'stage', 'status']);

export function isUntestable(row: YearRow): boolean { return row.status === 'untestable'; }

/** Display text for one cell of a per-year row; untestable rows never show scores. */
export function yearCell(row: YearRow, column: string): string {
  if (YEAR_PLAIN.has(column)) return safeText(row[column]);
  if (isUntestable(row)) return '—';
  return formatMetric(column, row[column]);
}

export type MissView = { columns: string[]; rows: string[][]; hidden: number };

/** Misses table model: union of detail keys; non-object detail falls back to one 'detail' column. */
export function missView(misses: { detail: unknown }[] | null | undefined, cap = MISS_CAP): MissView {
  const list = misses ?? [];
  const isObj = (d: unknown): d is Record<string, unknown> => typeof d === 'object' && d !== null && !Array.isArray(d);
  const keys = missColumns(list);
  const needsFallback = list.some((m) => !isObj(m.detail));
  const columns = needsFallback ? [...keys, 'detail'] : keys;
  const shown = list.slice(0, cap);
  const rows = shown.map((m) => columns.map((c) => isObj(m.detail) ? (c === 'detail' && !(c in m.detail) ? '—' : safeText(m.detail[c])) : c === 'detail' ? safeText(m.detail) : '—'));
  return { columns, rows, hidden: Math.max(0, list.length - cap) };
}

const YEAR_COUNT_KEYS = ['candidatesWithSubject', 'relatedOutsideWindow'] as const;
const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= MAX_SANE;

/** Optional per-year extras: free-text note and plain-integer counts. Anything else is ignored. */
export function yearDetails(row: YearRow): { note: string; counts: [string, string][] } {
  const raw = row.note;
  const note = raw === undefined || raw === null ? '' : safeText(raw);
  const counts = YEAR_COUNT_KEYS.filter((k) => isCount(row[k])).map((k): [string, string] => [k, String(row[k])]);
  return { note, counts };
}

/** 'Showing N of M misses' when the run's miss list was capped; null otherwise. */
export function truncationNotice(summary: unknown, shown: number): string | null {
  if (typeof summary !== 'object' || summary === null || Array.isArray(summary)) return null;
  const s = summary as Record<string, unknown>;
  if (s.missesTruncated !== true) return null;
  return isCount(s.missesTotal) ? `Showing ${shown} of ${s.missesTotal} misses` : `Showing ${shown} misses (truncated)`;
}
