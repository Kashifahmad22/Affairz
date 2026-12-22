/** Audit metadata is for ids, short codes, counts and field names only. Anything a person could have written (sentences, long text, HTML, e-mail, objects) is dropped, and only the key is kept, so the log can never become a copy of content or personal data. */
type Plain = string | number | boolean | null;
const PLAIN_TEXT = /^[A-Za-z0-9_.:-]{1,64}$/;
const MAX_LIST = 50;

const plain = (value: unknown): value is Plain =>
  value === null || typeof value === 'boolean' || (typeof value === 'number' && Number.isFinite(value)) || (typeof value === 'string' && PLAIN_TEXT.test(value));

/** The metadata to store, or null when there is nothing to record. Keys that were not plain are listed under `dropped` (sorted), without their values. */
export function cleanMetadata(input: Record<string, unknown> | undefined): Record<string, unknown> | null {
  if (!input) return null;
  const kept: Record<string, unknown> = {};
  const dropped: string[] = [];
  for (const [key, value] of Object.entries(input)) {
    if (value === undefined) continue;
    if (plain(value)) kept[key] = value;
    else if (Array.isArray(value) && value.every(plain)) kept[key] = value.slice(0, MAX_LIST);
    else dropped.push(key);
  }
  if (dropped.length) kept.dropped = dropped.sort();
  return Object.keys(kept).length ? kept : null;
}

/** The names of the fields a request sent, not their values, in a stable order. */
export const fieldNames = (body: Record<string, unknown>): string[] => Object.keys(body).filter((key) => body[key] !== undefined).sort();
