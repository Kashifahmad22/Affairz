import type { Prisma } from '@prisma/client';
import { paperByKey } from '../modules/editions/brief';

/** `source=the-hindu | the-indian-express | magazines`; anything else (including empty) means every source. */
export function sourceScope(value: unknown): Prisma.CurrentAffairWhereInput {
  if (value === 'magazines') return { source: { kind: 'MAGAZINE' } };
  const paper = paperByKey(value);
  return paper ? { source: { name: { equals: paper.name, mode: 'insensitive' } } } : {};
}

/** `date=YYYY-MM-DD` as a one-day publishedAt range (UTC); a date that does not exist is ignored. */
export function dayRange(value: unknown): { publishedAt?: { gte: Date; lt: Date } } {
  const match = typeof value === 'string' ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(value) : null;
  if (!match) return {};
  const start = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  if (start.toISOString().slice(0, 10) !== value) return {};
  return { publishedAt: { gte: start, lt: new Date(start.getTime() + 86400000) } };
}
