import type { Prisma } from '@prisma/client';
import { prisma } from '../../../lib/prisma';
import { primarySubject } from '../../../lib/subjectAttribution';
import { mixLines, numericScalars, snippet, staleCutoff, STALE_DAYS } from './contentRules';
import { statusCounts } from './overview';
import { TIME_ZONE, istDate } from './window';

/** "Live" means what a student can see: published and verified. */
const LIVE_ARTICLE = { publicationStatus: 'PUBLISHED', status: 'VERIFIED' } satisfies Prisma.CurrentAffairWhereInput;
const LIVE_PYQ = { publicationStatus: 'PUBLISHED', verificationStatus: 'VERIFIED' } satisfies Prisma.PYQQuestionWhereInput;
const UNTAGGED = 'Not tagged to a subject';

export const CONTENT_DEFINITIONS = {
  coverage: 'Questions and articles a student can see (published and verified), by subject. A current-affairs article and its practice questions count under one subject: the first of its tags in alphabetical order, the same rule students see. A low number means few published questions, not a weak subject.',
  mapping: 'Live articles with no previous-year question linked to them, and live previous-year questions with no article linked to them. A link is a row in the Mapping desk; its quality is not judged here.',
  sourceMix: 'Live articles by the newspaper or source named on them, by kind of piece, and how many were drafted with AI help.',
  funnel: 'Articles and previous-year questions by status right now. These are counts today, not speed or conversion.',
  drafts: `AI-drafted articles still in draft or review, and AI-drafted practice questions not yet published. "Waiting a while" means added more than ${STALE_DAYS} days ago; it says nothing about quality.`,
  topSaved: 'The articles and questions students saved most. Saving is not reading or answering. Only students\' saves are counted.',
  mappingQuality: 'The Evaluation desk\'s own latest numbers, repeated here as they are, with its own caveats. No new claim is made here.',
} as const;

export const CONTENT_NOT_COLLECTED = [
  { key: 'reads', label: 'Article reads, read completion and time on page', needs: 'Usage events (Phase D, needs your privacy decisions).' },
  { key: 'engagement', label: 'Which content engages students most', needs: 'Usage events. Saves and answers are shown as what they are, not as engagement.' },
  { key: 'cadence', label: 'Time from adding to publishing, and publishing pace', needs: 'A "published on" date, which is not stored today (optional, Phase D).' },
];

async function coverage() {
  const [subjects, topics, pyqs, articles, practice] = await Promise.all([
    prisma.subject.findMany({ select: { id: true, nameEn: true }, orderBy: { nameEn: 'asc' } }),
    prisma.topic.findMany({ select: { subjectId: true, _count: { select: { pyqs: { where: LIVE_PYQ } } } } }),
    prisma.pYQQuestion.groupBy({ by: ['subjectId'], where: LIVE_PYQ, _count: { _all: true } }),
    prisma.currentAffair.findMany({ where: LIVE_ARTICLE, select: { id: true, subjects: { select: { subject: { select: { id: true, nameEn: true } } } } } }),
    prisma.newsPracticeQuestion.groupBy({ by: ['currentAffairId'], where: { published: true, currentAffair: LIVE_ARTICLE }, _count: { _all: true } }),
  ]);
  const articleSubject = new Map(articles.map((a) => [a.id, primarySubject(a.subjects)?.nameEn ?? UNTAGGED]));
  const rows = new Map(subjects.map((s) => [s.nameEn, { subject: s.nameEn, topics: 0, topicsWithoutPyq: 0, livePyqs: 0, livePracticeQuestions: 0, liveArticles: 0 }]));
  const row = (name: string) => rows.get(name) ?? rows.set(name, { subject: name, topics: 0, topicsWithoutPyq: 0, livePyqs: 0, livePracticeQuestions: 0, liveArticles: 0 }).get(name)!;
  const nameOf = new Map(subjects.map((s) => [s.id, s.nameEn]));
  for (const topic of topics) { const r = row(nameOf.get(topic.subjectId) ?? UNTAGGED); r.topics += 1; if (topic._count.pyqs === 0) r.topicsWithoutPyq += 1; }
  for (const group of pyqs) row(group.subjectId ? nameOf.get(group.subjectId) ?? UNTAGGED : UNTAGGED).livePyqs += group._count._all;
  for (const name of articleSubject.values()) row(name).liveArticles += 1;
  for (const group of practice) row(articleSubject.get(group.currentAffairId) ?? UNTAGGED).livePracticeQuestions += group._count._all;
  const all = [...rows.values()];
  const keep = (r: (typeof all)[number]) => r.subject !== UNTAGGED || r.livePyqs + r.livePracticeQuestions + r.liveArticles > 0;
  return all.filter(keep).sort((a, b) => (a.subject === UNTAGGED ? 1 : 0) - (b.subject === UNTAGGED ? 1 : 0) || a.subject.localeCompare(b.subject, 'en'));
}

const mapping = async () => {
  const [articles, articlesUnlinked, pyqs, pyqsUnlinked] = await Promise.all([
    prisma.currentAffair.count({ where: LIVE_ARTICLE }),
    prisma.currentAffair.count({ where: { ...LIVE_ARTICLE, mappings: { none: {} } } }),
    prisma.pYQQuestion.count({ where: LIVE_PYQ }),
    prisma.pYQQuestion.count({ where: { ...LIVE_PYQ, mappings: { none: {} } } }),
  ]);
  return { liveArticles: articles, articlesWithoutLink: articlesUnlinked, livePyqs: pyqs, pyqsWithoutLink: pyqsUnlinked };
};

const sourceMix = async () => {
  const [bySource, byKind, aiDrafted, total] = await Promise.all([
    prisma.currentAffair.groupBy({ by: ['sourceName'], where: LIVE_ARTICLE, _count: { _all: true } }),
    prisma.currentAffair.groupBy({ by: ['contentKind'], where: LIVE_ARTICLE, _count: { _all: true } }),
    prisma.currentAffair.count({ where: { ...LIVE_ARTICLE, aiDrafted: true } }),
    prisma.currentAffair.count({ where: LIVE_ARTICLE }),
  ]);
  return {
    liveArticles: total, aiDrafted,
    bySource: mixLines(bySource.map((g) => ({ name: g.sourceName, n: g._count._all })), 8),
    byKind: mixLines(byKind.map((g) => ({ name: g.contentKind, n: g._count._all })), 3),
  };
};

const drafts = async (now: Date) => {
  const before = { lt: staleCutoff(now) };
  const articles = { aiDrafted: true, status: { in: ['DRAFT', 'PENDING_REVIEW'] } } satisfies Prisma.CurrentAffairWhereInput;
  const [aiArticles, aiArticlesStale, questions, questionsStale] = await Promise.all([
    prisma.currentAffair.count({ where: articles }),
    prisma.currentAffair.count({ where: { ...articles, createdAt: before } }),
    prisma.newsPracticeQuestion.count({ where: { published: false } }),
    prisma.newsPracticeQuestion.count({ where: { published: false, createdAt: before } }),
  ]);
  return { staleAfterDays: STALE_DAYS, aiArticles: { total: aiArticles, waitingAWhile: aiArticlesStale }, aiQuestions: { total: questions, waitingAWhile: questionsStale } };
};

const topSaved = async () => {
  const students = { user: { role: 'STUDENT' } } satisfies Prisma.UserBookmarkWhereInput;
  const [articleSaves, pyqSaves] = await Promise.all([
    prisma.currentAffairBookmark.groupBy({ by: ['currentAffairId'], where: students, _count: { _all: true }, orderBy: [{ _count: { currentAffairId: 'desc' } }, { currentAffairId: 'asc' }], take: 10 }),
    prisma.userBookmark.groupBy({ by: ['pyqQuestionId'], where: students, _count: { _all: true }, orderBy: [{ _count: { pyqQuestionId: 'desc' } }, { pyqQuestionId: 'asc' }], take: 10 }),
  ]);
  const [articles, pyqs] = await Promise.all([
    prisma.currentAffair.findMany({ where: { id: { in: articleSaves.map((g) => g.currentAffairId) } }, select: { id: true, headlineEn: true } }),
    prisma.pYQQuestion.findMany({ where: { id: { in: pyqSaves.map((g) => g.pyqQuestionId) } }, select: { id: true, questionNumber: true, questionEn: true, paper: { select: { year: true, paperName: true } } } }),
  ]);
  return {
    articles: articleSaves.flatMap((g) => { const a = articles.find((x) => x.id === g.currentAffairId); return a ? [{ headline: a.headlineEn, saves: g._count._all }] : []; }),
    pyqs: pyqSaves.flatMap((g) => { const q = pyqs.find((x) => x.id === g.pyqQuestionId); return q ? [{ year: q.paper.year, paperName: q.paper.paperName, questionNumber: q.questionNumber, snippet: snippet(q.questionEn), saves: g._count._all }] : []; }),
  };
};

const mappingQuality = async () => {
  const [linking, backtest, labels] = await Promise.all([
    prisma.evalRun.findFirst({ where: { kind: 'LINKING' }, orderBy: { createdAt: 'desc' }, select: { kind: true, method: true, createdAt: true, metrics: true } }),
    prisma.evalRun.findFirst({ where: { kind: 'BACKTEST' }, orderBy: { createdAt: 'desc' }, select: { kind: true, method: true, createdAt: true, metrics: true } }),
    prisma.evalJudgment.groupBy({ by: ['label'], _count: { _all: true } }),
  ]);
  const count = (label: string) => labels.find((l) => l.label === label)?._count._all ?? 0;
  const judgments = { high: count('HIGH'), medium: count('MEDIUM'), low: count('LOW'), notRelated: count('NOT_RELATED') };
  return {
    latestRuns: [linking, backtest].flatMap((run) => run ? [{ kind: run.kind, method: run.method, ranAt: run.createdAt.toISOString(), metrics: numericScalars(run.metrics) }] : []),
    judgments: { ...judgments, total: judgments.high + judgments.medium + judgments.low + judgments.notRelated },
  };
};

/** Content overview for the admin: what exists, where the gaps are, what waits for an editor. Aggregates and admin-only titles; never an answer key, source text or a student. */
export async function buildContent(now: Date) {
  const [bySubject, links, mix, articles, pyqs, waiting, saved, quality] = await Promise.all([coverage(), mapping(), sourceMix(), statusCounts('currentAffair'), statusCounts('pYQQuestion'), drafts(now), topSaved(), mappingQuality()]);
  return {
    asOf: now.toISOString(), today: istDate(now), timeZone: TIME_ZONE,
    coverage: bySubject, mapping: links, sourceMix: mix, funnel: { articles, pyqs }, drafts: waiting, topSaved: saved, mappingQuality: quality,
    definitions: CONTENT_DEFINITIONS, notCollected: CONTENT_NOT_COLLECTED,
  };
}
