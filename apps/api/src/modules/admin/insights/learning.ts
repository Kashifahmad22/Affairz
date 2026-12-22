import { Prisma } from '@prisma/client';
import { prisma } from '../../../lib/prisma';
import { primarySubject } from '../../../lib/subjectAttribution';
import { BUCKETS, MIN_GROUP, cohortLine, subjectLine, weekStartIst, type CohortRow, type SubjectRow } from './learningRules';
import { TIME_ZONE, istDate } from './window';

const DAY_MS = 86_400_000;
// createdAt is UTC without a zone: read it as UTC first, then show it in India time.
const IST = (column: string) => Prisma.raw(`((${column} AT TIME ZONE 'UTC') AT TIME ZONE '${TIME_ZONE}')`);

export const LEARNING_DEFINITIONS = {
  modeSplit: 'Answers saved by students in the period, repeats included, by where they were answered.',
  distribution: 'Students grouped by how many different questions they answered (not skipped) in the period. Each question counts once per student and mode. A group with fewer than 5 students is not shown.',
  subjectAccuracy: 'Right and wrong answers by subject. Only each student\'s first answer to a question in the period counts, and only answers that could be marked. A current-affairs question counts toward its article\'s alphabetically first subject, as students see it. A subject with fewer than 5 students is not shown. Accuracy is the share of marked answers that were right, so it describes the questions, not the students.',
  cohorts: 'For students who signed up in a week: how many saved an answer in any later week. This is "came back and answered", not app retention; students who only read are not seen. The current week is too early, and a week with fewer than 5 sign-ups is not shown.',
} as const;

const modeSplit = async (start: Date) => {
  const [pyq, ca] = await Promise.all([
    prisma.$queryRaw<{ mode: string; n: number }[]>(Prisma.sql`SELECT a.mode::text AS mode, count(*)::int AS n FROM "QuestionAttempt" a JOIN "User" u ON u.id = a."userId" AND u.role = 'STUDENT' WHERE a."createdAt" >= ${start} GROUP BY 1`),
    prisma.$queryRaw<{ n: number }[]>(Prisma.sql`SELECT count(*)::int AS n FROM "NewsQuestionAttempt" a JOIN "User" u ON u.id = a."userId" AND u.role = 'STUDENT' WHERE a."createdAt" >= ${start}`),
  ]);
  const of = (mode: string) => pyq.find((row) => row.mode === mode)?.n ?? 0;
  return { pyqSolve: of('PYQ'), pyqPractice: of('PRACTICE'), currentAffairsPractice: ca[0]?.n ?? 0 };
};

const distribution = async (start: Date) => {
  const rows = await prisma.$queryRaw<{ n: number; students: number }[]>(Prisma.sql`
    WITH answered AS (
      SELECT a."userId", a.mode::text AS m, a."pyqQuestionId"::text AS q FROM "QuestionAttempt" a JOIN "User" u ON u.id = a."userId" AND u.role = 'STUDENT'
        WHERE a."createdAt" >= ${start} AND a."selectedOptionId" IS NOT NULL GROUP BY 1, 2, 3
      UNION ALL
      SELECT a."userId", 'CA', a."newsQuestionId"::text FROM "NewsQuestionAttempt" a JOIN "User" u ON u.id = a."userId" AND u.role = 'STUDENT'
        WHERE a."createdAt" >= ${start} AND a."selectedLabel" IS NOT NULL GROUP BY 1, 2, 3
    ), per_student AS (SELECT "userId", count(*)::int AS n FROM answered GROUP BY 1)
    SELECT n, count(*)::int AS students FROM per_student GROUP BY n`);
  const total = rows.reduce((sum, row) => sum + row.students, 0);
  const lines = BUCKETS.map((bucket) => {
    const students = rows.filter((row) => row.n >= bucket.min && row.n <= bucket.max).reduce((sum, row) => sum + row.students, 0);
    return { key: bucket.key, label: bucket.label, withheld: students < MIN_GROUP, students: students >= MIN_GROUP ? students : null };
  });
  return { studentsAnswering: total, buckets: lines };
};

const subjectAccuracy = async (start: Date) => {
  const articles = await prisma.currentAffair.findMany({ where: { subjects: { some: {} } }, select: { id: true, subjects: { select: { subject: { select: { id: true, nameEn: true } } } } } });
  const mapped = articles.flatMap((article) => { const subject = primarySubject(article.subjects); return subject ? [{ id: article.id, subject: subject.nameEn }] : []; });
  const rows = await prisma.$queryRaw<SubjectRow[]>(Prisma.sql`
    WITH pyq AS (
      SELECT DISTINCT ON (a."userId", a.mode, a."pyqQuestionId") a."userId" AS u, COALESCE(s."nameEn", 'Unclassified') AS subject, a."isCorrect" AS ok
      FROM "QuestionAttempt" a JOIN "User" us ON us.id = a."userId" AND us.role = 'STUDENT' JOIN "PYQQuestion" q ON q.id = a."pyqQuestionId" LEFT JOIN "Subject" s ON s.id = q."subjectId"
      WHERE a."createdAt" >= ${start} AND a."selectedOptionId" IS NOT NULL
      ORDER BY a."userId", a.mode, a."pyqQuestionId", a."createdAt", a.id
    ), ca AS (
      SELECT DISTINCT ON (a."userId", a."newsQuestionId") a."userId" AS u, COALESCE(m.subject, 'Unclassified') AS subject, a."isCorrect" AS ok
      FROM "NewsQuestionAttempt" a JOIN "User" us ON us.id = a."userId" AND us.role = 'STUDENT' JOIN "NewsPracticeQuestion" n ON n.id = a."newsQuestionId"
      LEFT JOIN unnest(${mapped.map((m) => m.id)}::uuid[], ${mapped.map((m) => m.subject)}::text[]) AS m(article, subject) ON m.article = n."currentAffairId"
      WHERE a."createdAt" >= ${start} AND a."selectedLabel" IS NOT NULL
      ORDER BY a."userId", a."newsQuestionId", a."createdAt", a.id
    )
    SELECT subject, count(DISTINCT u)::int AS students, (count(*) FILTER (WHERE ok IS TRUE))::int AS correct, (count(*) FILTER (WHERE ok IS FALSE))::int AS wrong
    FROM (SELECT * FROM pyq UNION ALL SELECT * FROM ca) t WHERE ok IS NOT NULL GROUP BY subject`);
  return rows.map(subjectLine).sort((a, b) => (b.scored ?? -1) - (a.scored ?? -1) || a.subject.localeCompare(b.subject, 'en'));
};

const cohorts = async (now: Date, days: number) => {
  // The first instant of the India-time Monday of the week that holds the start of the period.
  const start = new Date(Date.parse(`${weekStartIst(new Date(now.getTime() - days * DAY_MS))}T00:00:00Z`) - 330 * 60_000);
  const rows = await prisma.$queryRaw<{ week: string; signed_up: number; answered_later: number }[]>(Prisma.sql`
    WITH s AS (SELECT id, date_trunc('week', ${IST('"createdAt"')})::date AS wk FROM "User" WHERE role = 'STUDENT' AND "createdAt" >= ${start}),
    act AS (SELECT DISTINCT x."userId", date_trunc('week', ${IST('x."createdAt"')})::date AS wk
      FROM (SELECT "userId", "createdAt" FROM "QuestionAttempt" WHERE "createdAt" >= ${start} UNION ALL SELECT "userId", "createdAt" FROM "NewsQuestionAttempt" WHERE "createdAt" >= ${start}) x)
    SELECT to_char(s.wk, 'YYYY-MM-DD') AS week, count(*)::int AS signed_up,
      (count(*) FILTER (WHERE EXISTS (SELECT 1 FROM act WHERE act."userId" = s.id AND act.wk > s.wk)))::int AS answered_later
    FROM s GROUP BY s.wk ORDER BY s.wk`);
  const current = weekStartIst(now);
  return rows.map((row: { week: string; signed_up: number; answered_later: number }) => cohortLine({ weekStart: row.week, signedUp: row.signed_up, answeredLater: row.answered_later } satisfies CohortRow, current));
};

/** Learning activity across all students, as aggregates with the small-group rule applied. Never names or identifies a student. */
export async function buildLearning(now: Date, days: number) {
  const start = new Date(now.getTime() - days * DAY_MS);
  const [split, spread, subjects, weeks] = await Promise.all([modeSplit(start), distribution(start), subjectAccuracy(start), cohorts(now, days)]);
  return { asOf: now.toISOString(), today: istDate(now), timeZone: TIME_ZONE, weekStartsOn: 'Monday', windowDays: days, minGroup: MIN_GROUP, modeSplit: split, distribution: spread, subjectAccuracy: subjects, cohorts: weeks, definitions: LEARNING_DEFINITIONS };
}
