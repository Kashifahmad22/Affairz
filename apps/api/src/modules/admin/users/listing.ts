/** Pure helpers for the admin user list: page size, cursor and the e-mail mask (decisions D5 and the approved C0 limits). */
export const DEFAULT_PAGE_SIZE = 50;
export const MAX_PAGE_SIZE = 100;

/** A whole number from 1 to 100; missing means 50. */
export function parseLimit(raw: unknown): number | { error: string } {
  if (raw === undefined) return DEFAULT_PAGE_SIZE;
  const message = `limit must be a whole number from 1 to ${MAX_PAGE_SIZE}`;
  if (typeof raw !== 'string' || !/^\d+$/.test(raw)) return { error: message };
  const value = Number(raw);
  return value >= 1 && value <= MAX_PAGE_SIZE ? value : { error: message };
}

export type Cursor = { at: Date; id: string };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** An opaque position in the newest-first list. */
export const encodeCursor = (cursor: Cursor) => Buffer.from(JSON.stringify({ t: cursor.at.toISOString(), id: cursor.id })).toString('base64url');

/** Reads a cursor back; anything that is not one we made returns null (the route answers 400). */
export function decodeCursor(raw: unknown): Cursor | null {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > 200) return null;
  try {
    const value = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8')) as { t?: unknown; id?: unknown };
    if (typeof value.t !== 'string' || typeof value.id !== 'string' || !UUID.test(value.id)) return null;
    const at = new Date(value.t);
    return Number.isNaN(at.getTime()) || at.toISOString() !== value.t ? null : { at, id: value.id };
  } catch { return null; }
}

/** "k***@example.com": enough to recognise an account, not enough to read the address out of a list. */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf('@');
  if (at < 1) return '***';
  return `${email.slice(0, 1)}***${email.slice(at)}`;
}

export const MIN_SEARCH = 3;
export const MAX_SEARCH = 80;

/**
 * The text to search for. No term (or only spaces) means no search. A term of 1 or 2 characters is refused: with masked e-mail, a one-letter search
 * paged to the end would still walk every account. A repeated parameter is not a string and is refused too.
 */
export function parseSearch(raw: unknown): string | { error: string } {
  if (raw === undefined) return '';
  if (typeof raw !== 'string') return { error: 'q must be text' };
  const term = raw.trim().slice(0, MAX_SEARCH);
  if (term.length === 0) return '';
  return term.length >= MIN_SEARCH ? term : { error: `Type at least ${MIN_SEARCH} characters to search` };
}

/** `neverAnswered=true` keeps accounts with no answer in either attempt table; missing or `false` keeps everyone. */
export function parseNeverAnswered(raw: unknown): boolean | { error: string } {
  if (raw === undefined || raw === 'false') return false;
  return raw === 'true' ? true : { error: 'neverAnswered must be true or false' };
}
