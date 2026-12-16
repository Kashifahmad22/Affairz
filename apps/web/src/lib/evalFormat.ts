const RATE = /recall|precision|coverage|accuracy/i;

export function isRateKey(key: string): boolean { return RATE.test(key); }

export function safeText(value: unknown): string {
  if (value === null || value === undefined) return '—';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  try { return JSON.stringify(value) ?? '—'; } catch { return '[unprintable]'; }
}

export function formatMetric(key: string, value: unknown): string {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return '—';
    return isRateKey(key) ? `${(value * 100).toFixed(1)}%` : value.toFixed(3);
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
