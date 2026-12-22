import { Prisma } from '@prisma/client';
import { prisma } from '../../../lib/prisma';
import { decodeCursor, encodeCursor, questionLine, MIN_SCORED, MIN_STUDENTS } from './questionRules';
import { snippet } from './contentRules';

export type Kind = 'pyq' | 'practice';
export type Sort = 'missed' | 'attempts' | 'worth-checking';

export const QUESTION_DEFINITIONS = {
  counted: 'Only each student\'s first answer to a question counts (for previous-year questions, the first in each mode). Repeats are not counted, and only student accounts are included.',
  rates: `A rate is shown only for a question with at least ${MIN_SCORED} marked answers from at least ${MIN_STUDENTS} students. Below that the row says "Too few answers", so a small number is never read as a pattern.`,
  worthChecking: 'A question that meets the minimum and either has fewer than 15% right, or has at least half wrong with one wrong option chosen in at least 80% of the wrong answers. It is a reason for an editor to look at the question and its explanation, not a finding that the key is wrong.',
} as const;

type Agg = { id: string; answers_saved: number; students: number; scored_students: number; scored: number; correct: number; skipped: number; top_label: string | null; top_n: number | null };

/** One row per question that a student has answered, from the first answers only. Table and column names are fixed constants, never request input. */
function aggregate(kind: Kind): Promise<Agg[]> {
  const pyq = kind === 'pyq';
  const table = Prisma.raw(pyq ? '"QuestionAttempt"' : '"NewsQuestionAttempt"');
  const qcol = Prisma.raw(pyq ? '"pyqQuestionId"' : '"newsQuestionId"');
  const optcol = Prisma.raw(pyq ? '"selectedOptionId"' : '"selectedLabel"');
  const distinctOn = Prisma.raw(pyq ? 'a."userId", a.mode, a."pyqQuestionId"' : 'a."userId", a."newsQuestionId"');
  const label = pyq ? Prisma.sql`(SELECT o.label::text FROM "QuestionOption" o WHERE o.id = t.opt)` : Prisma.sql`t.opt::text`;
  return prisma.$queryRaw<Agg[]>(Prisma.sql`
    WITH f AS (
      SELECT DISTINCT ON (${distinctOn}) a.${qcol} AS q, a."userId" AS u, a."isCorrect" AS ok, a.${optcol} AS opt
      FROM ${table} a JOIN "User" us ON us.id = a."userId" AND us.role = 'STUDENT'
      ORDER BY ${distinctOn}, a."createdAt", a.id
    ), agg AS (
      SELECT q, count(*) FILTER (WHERE ok IS NOT NULL)::int AS scored, count(*) FILTER (WHERE ok IS TRUE)::int AS correct,
        count(*) FILTER (WHERE ok IS NULL)::int AS skipped, count(DISTINCT u)::int AS students, count(DISTINCT u) FILTER (WHERE ok IS NOT NULL)::int AS scored_students
      FROM f GROUP BY q
    ), saved AS (
      SELECT a.${qcol} AS q, count(*)::int AS n FROM ${table} a JOIN "User" us ON us.id = a."userId" AND us.role = 'STUDENT' GROUP BY 1
    ), t AS (
      SELECT DISTINCT ON (q) q, opt, count(*)::int AS n FROM f WHERE ok IS FALSE AND opt IS NOT NULL GROUP BY q, opt ORDER BY q, count(*) DESC, opt
    )
    SELECT agg.q::text AS id, saved.n AS answers_saved, agg.students, agg.scored_students, agg.scored, agg.correct, agg.skipped, ${label} AS top_label, t.n AS top_n
    FROM agg JOIN saved ON saved.q = agg.q LEFT JOIN t ON t.q = agg.q`);
}

const identities = async (kind: Kind, ids: string[]) => {
  if (kind === 'pyq') {
    const rows = await prisma.pYQQuestion.findMany({ where: { id: { in: ids } }, select: { id: true, questionNumber: true, questionEn: true, subject: { select: { nameEn: true } }, paper: { select: { year: true, paperName: true } } } });
    return new Map(rows.map((r) => [r.id, { year: r.paper.year, paperName: r.paper.paperName, questionNumber: r.questionNumber, subject: r.subject?.nameEn ?? null, snippet: snippet(r.questionEn) }]));
  }
  const rows = await prisma.newsPracticeQuestion.findMany({ where: { id: { in: ids } }, select: { id: true, position: true, questionEn: true, currentAffair: { select: { headlineEn: true } } } });
  return new Map(rows.map((r) => [r.id, { article: r.currentAffair.headlineEn, position: r.position + 1, snippet: snippet(r.questionEn) }]));
};

/** Question performance across students. Returns counts and the rules' flags only; never the correct option or a student. */
export async function buildQuestions(kind: Kind, sort: Sort, limit: number, cursor: string | undefined) {
  const offset = decodeCursor(cursor);
  if (offset === null) return { error: 'The page token is not valid.' } as const;
  const lines = (await aggregate(kind)).map((r) => ({
    id: r.id, share: r.scored ? r.correct / r.scored : 1, scored: r.scored,
    line: questionLine({ answersSaved: r.answers_saved, students: r.students, scoredStudents: r.scored_students, scored: r.scored, correct: r.correct, skipped: r.skipped, topWrong: r.top_label && r.top_n ? { label: r.top_label, n: r.top_n } : null }),
  }));
  const tooFew = lines.filter((l) => l.line.sample === 'too_few').length;
  const kept = sort === 'attempts' ? lines : lines.filter((l) => l.line.sample === 'ok' && (sort === 'missed' || l.line.worthChecking));
  kept.sort(sort === 'attempts' ? (a, b) => b.line.answersSaved - a.line.answersSaved || (a.id < b.id ? -1 : 1) : (a, b) => a.share - b.share || b.scored - a.scored || (a.id < b.id ? -1 : 1));
  const page = kept.slice(offset, offset + limit);
  const who = await identities(kind, page.map((l) => l.id));
  return {
    error: undefined,
    data: { kind, sort, minScored: MIN_SCORED, minStudents: MIN_STUDENTS, total: kept.length, withheldForTooFewAnswers: sort === 'attempts' ? 0 : tooFew, definitions: QUESTION_DEFINITIONS,
      rows: page.map((l) => ({ id: l.id, ...who.get(l.id), ...l.line })) },
    nextCursor: offset + limit < kept.length ? encodeCursor(offset + limit) : null,
  } as const;
}
