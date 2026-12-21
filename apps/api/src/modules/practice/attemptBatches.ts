/**
 * Reads a student's whole answer history in key-ordered batches instead of one capped query. Rows are ordered newest first with the row id as
 * the tie-break, so a batch boundary can fall between rows with the same timestamp without skipping or repeating any.
 */
export type RowKey = { createdAt: Date; id: string };

/** The rows strictly after `cursor` in (createdAt desc, id desc) order. */
export const afterKey = (cursor: RowKey | null) => (cursor ? { OR: [{ createdAt: { lt: cursor.createdAt } }, { createdAt: cursor.createdAt, id: { lt: cursor.id } }] } : {});
export const newestFirst = [{ createdAt: 'desc' }, { id: 'desc' }] as const;

/**
 * Pages through `fetchPage` until the table is exhausted or `maxRows` rows are held. When the limit is reached, one more row is asked for, so
 * `truncated` is true only when an older row really exists (a history of exactly `maxRows` rows is complete).
 */
export async function readAllRows<T extends RowKey>(fetchPage: (cursor: RowKey | null, take: number) => Promise<T[]>, maxRows: number, batchSize: number): Promise<{ rows: T[]; truncated: boolean }> {
  const rows: T[] = []; let cursor: RowKey | null = null;
  while (rows.length < maxRows) {
    const take = Math.min(batchSize, maxRows - rows.length);
    const page = await fetchPage(cursor, take);
    for (const row of page) rows.push(row);
    if (page.length < take) return { rows, truncated: false };
    cursor = page[page.length - 1] ?? null;
  }
  return { rows, truncated: (await fetchPage(cursor, 1)).length > 0 };
}

/** Looks each distinct id up once (in chunks), however many answers refer to it. */
export async function lookUpOnce<K, V>(keys: K[], chunk: number, fetchChunk: (keys: K[]) => Promise<Map<K, V>>): Promise<Map<K, V>> {
  const found = new Map<K, V>(); const distinct = [...new Set(keys)];
  for (let i = 0; i < distinct.length; i += chunk) for (const [key, value] of await fetchChunk(distinct.slice(i, i + chunk))) found.set(key, value);
  return found;
}
