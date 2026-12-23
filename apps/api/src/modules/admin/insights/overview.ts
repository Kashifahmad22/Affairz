import { Prisma } from '@prisma/client';
import { prisma } from '../../../lib/prisma';
import { DEFINITIONS, NOT_COLLECTED } from './definitions';
import { editionFreshnessByPaper } from './editionFreshness';
import { TIME_ZONE, fillDaily, istDate, istDayStart, windowDays } from './window';

type DayRow = { d: string; n: number };
const DAY_MS = 86_400_000;

/** createdAt is stored as UTC without a zone, so it is first read as UTC and then shown in India time. Counts per IST day of student answers in one attempt table since `start`. Raw SQL so the day is cut in Indian Standard Time inside the database. */
const answersPerDay = (table: 'QuestionAttempt' | 'NewsQuestionAttempt', start: Date) => prisma.$queryRaw<DayRow[]>(Prisma.sql`
  SELECT to_char(((a."createdAt" AT TIME ZONE 'UTC') AT TIME ZONE ${TIME_ZONE})::date, 'YYYY-MM-DD') AS d, count(*)::int AS n
  FROM ${Prisma.raw(`"${table}"`)} a JOIN "User" u ON u.id = a."userId" AND u.role = 'STUDENT'
  WHERE a."createdAt" >= ${start} GROUP BY 1`);

const registrationsPerDay = (start: Date) => prisma.$queryRaw<DayRow[]>(Prisma.sql`
  SELECT to_char((("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE ${TIME_ZONE})::date, 'YYYY-MM-DD') AS d, count(*)::int AS n
  FROM "User" WHERE role = 'STUDENT' AND "createdAt" >= ${start} GROUP BY 1`);

/** Distinct students with at least one saved answer, in either table, from `from` (inclusive) to `to` (exclusive). */
async function answeringActive(from: Date, to: Date) {
  const [row] = await prisma.$queryRaw<{ n: number }[]>(Prisma.sql`
    SELECT count(*)::int AS n FROM (
      SELECT a."userId" FROM "QuestionAttempt" a JOIN "User" u ON u.id = a."userId" AND u.role = 'STUDENT' WHERE a."createdAt" >= ${from} AND a."createdAt" < ${to}
      UNION
      SELECT a."userId" FROM "NewsQuestionAttempt" a JOIN "User" u ON u.id = a."userId" AND u.role = 'STUDENT' WHERE a."createdAt" >= ${from} AND a."createdAt" < ${to}
    ) t`);
  return row?.n ?? 0;
}

export const statusCounts = (model: 'currentAffair' | 'pYQQuestion') => {
  const verification = model === 'currentAffair' ? 'status' : 'verificationStatus';
  const delegate = prisma[model] as unknown as { count: (args: { where: Record<string, unknown> }) => Promise<number> };
  return Promise.all([
    delegate.count({ where: {} }),
    delegate.count({ where: { publicationStatus: 'DRAFT' } }),
    delegate.count({ where: { [verification]: 'PENDING_REVIEW' } }),
    delegate.count({ where: { publicationStatus: 'PUBLISHED', [verification]: 'VERIFIED' } }),
    delegate.count({ where: { publicationStatus: 'ARCHIVED' } }),
  ]).then(([total, draft, inReview, published, archived]) => ({ total, draft, inReview, published, archived }));
};

/** The admin Overview: aggregates only (no names, emails, answers or answer keys), built from tables that exist today. */
export async function buildOverview(now: Date, days: number) {
  const { start, dates } = windowDays(now, days);
  const todayStart = istDayStart(now);
  const yesterdayStart = new Date(todayStart.getTime() - DAY_MS);
  const [students, registered, pyqPerDay, caPerDay, activeYesterday, active7, active30, articles, pyqs, aiDrafts, pending, oldestBatch, lastImport, editions, articleBookmarks, pyqBookmarks, freshness] = await Promise.all([
    prisma.user.count({ where: { role: 'STUDENT' } }),
    registrationsPerDay(start),
    answersPerDay('QuestionAttempt', start),
    answersPerDay('NewsQuestionAttempt', start),
    answeringActive(yesterdayStart, todayStart),
    answeringActive(new Date(now.getTime() - 7 * DAY_MS), now),
    answeringActive(new Date(now.getTime() - 30 * DAY_MS), now),
    statusCounts('currentAffair'),
    statusCounts('pYQQuestion'),
    prisma.newsPracticeQuestion.count({ where: { published: false } }),
    prisma.importItem.count({ where: { status: 'PENDING' } }),
    prisma.importBatch.findFirst({ where: { items: { some: { status: 'PENDING' } } }, orderBy: { createdAt: 'asc' }, select: { createdAt: true, fileName: true, itemCount: true } }),
    prisma.importBatch.findFirst({ orderBy: { createdAt: 'desc' }, select: { createdAt: true, fileName: true, itemCount: true, kind: true } }),
    prisma.dailyEdition.findMany({ distinct: ['sourceId'], orderBy: [{ sourceId: 'asc' }, { editionDate: 'desc' }], select: { editionDate: true, publicationStatus: true, source: { select: { name: true } } } }),
    prisma.currentAffairBookmark.count({ where: { createdAt: { gte: start } } }),
    prisma.userBookmark.count({ where: { createdAt: { gte: start } } }),
    editionFreshnessByPaper(now),
  ]);
  const registrationSeries = fillDaily(dates, registered);
  const pyqSeries = fillDaily(dates, pyqPerDay);
  const caSeries = fillDaily(dates, caPerDay);
  return {
    asOf: now.toISOString(), today: istDate(now), timeZone: TIME_ZONE, weekStartsOn: 'Monday', windowDays: days,
    registrations: { totalStudents: students, inWindow: registrationSeries.reduce((sum, day) => sum + day.count, 0), daily: registrationSeries },
    answeringActive: { yesterday: activeYesterday, last7Days: active7, last30Days: active30 },
    answers: { inWindow: pyqSeries.reduce((s, d) => s + d.count, 0) + caSeries.reduce((s, d) => s + d.count, 0), daily: dates.map((date, i) => ({ date, pyq: pyqSeries[i]!.count, currentAffairs: caSeries[i]!.count })) },
    pipeline: { articles, pyqs, aiQuestionDrafts: aiDrafts },
    reviewQueue: { pendingItems: pending, oldestBatchWithPending: oldestBatch ? { addedAt: oldestBatch.createdAt.toISOString(), fileName: oldestBatch.fileName, itemCount: oldestBatch.itemCount } : null },
    lastImport: lastImport ? { addedAt: lastImport.createdAt.toISOString(), fileName: lastImport.fileName, itemCount: lastImport.itemCount, kind: lastImport.kind } : null,
    editions: editions.map((e) => ({ paper: e.source.name, latestEditionDate: e.editionDate.toISOString().slice(0, 10), publicationStatus: e.publicationStatus })),
    editionFreshness: freshness,
    bookmarks: { savedInWindow: articleBookmarks + pyqBookmarks },
    definitions: DEFINITIONS,
    notCollected: NOT_COLLECTED,
  };
}
