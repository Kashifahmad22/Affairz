import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma';
import { publicNewsSelect, publicPyqSelect, publishedNewsWhere, publishedPyqWhere, withLicensedText } from '../../lib/publicProjections';

const router = Router();
const publicMapping = {
  where: { pyqQuestion: publishedPyqWhere },
  select: { relevanceNote: true, relevanceStrength: true, examinationId: true, pyqQuestion: { select: publicPyqSelect } },
} as const;

/** `month=YYYY-MM` becomes a publishedAt range (UTC); anything else is ignored. */
const monthRange = (value: unknown) => {
  const match = typeof value === 'string' ? /^(\d{4})-(0[1-9]|1[0-2])$/.exec(value) : null;
  if (!match) return {};
  const start = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, 1));
  return { publishedAt: { gte: start, lt: new Date(Date.UTC(Number(match[1]), Number(match[2]), 1)) } };
};
router.get('/', async (req, res, next) => {
  try {
    const page = Math.max(Number(req.query.page) || 1, 1);
    const pageSize = Math.min(Math.max(Number(req.query.pageSize) || 20, 1), 50);
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const caTypes = ['SCHEME_OR_POLICY', 'LAW_OR_BODY', 'AWARD_OR_HONOUR', 'SPORTS', 'SUMMIT_OR_INTERNATIONAL', 'REPORT_OR_INDEX', 'PLACE_OR_PERSON_IN_NEWS', 'SCIENCE_TECH_OR_SPACE', 'DEFENCE_OR_EXERCISE', 'ECONOMY_DATA_OR_INSTITUTION', 'ENVIRONMENT_OR_WILDLIFE', 'UP_SPECIFIC', 'OTHER'];
    const formats = ['SINGLE_CORRECT', 'MULTIPLE_STATEMENTS', 'ASSERTION_REASON', 'MATCH_FOLLOWING', 'CHRONOLOGY'];
    const caType = caTypes.find((value) => value === req.query.caType);
    const format = formats.find((value) => value === req.query.format);
    const subjectId = typeof req.query.subjectId === 'string' && /^[0-9a-f-]{36}$/i.test(req.query.subjectId) ? req.query.subjectId : undefined;
    const where = {
      ...publishedNewsWhere,
      ...monthRange(req.query.month),
      ...(caType ? { caType } : {}),
      ...(format ? { likelyFormats: { has: format } } : {}),
      ...(subjectId ? { subjects: { some: { subjectId } } } : {}),
      ...(search ? { OR: [{ headlineEn: { contains: search, mode: 'insensitive' as const } }, { headlineHi: { contains: search, mode: 'insensitive' as const } }] } : {}),
    };
    const [items, total] = await Promise.all([
      prisma.currentAffair.findMany({ where, orderBy: [{ publishedAt: 'desc' }, { headlineEn: 'asc' }], skip: (page - 1) * pageSize, take: pageSize, select: { ...publicNewsSelect, _count: { select: { practiceQuestions: { where: { published: true } } } } } }),
      prisma.currentAffair.count({ where }),
    ]);
    res.json({ success: true, data: items, meta: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } });
  } catch (error) { next(error); }
});

const uuidParam = (value: unknown) => (typeof value === 'string' && /^[0-9a-f-]{36}$/i.test(value) ? value : undefined);

/** Study material for flashcards and notes: published articles with their summary and key facts. Student-safe projection only. */
router.get('/study', async (req, res, next) => {
  try {
    const subjectId = uuidParam(req.query.subjectId);
    const limit = Math.min(Math.max(Number(req.query.limit) || 60, 1), 100);
    const items = await prisma.currentAffair.findMany({
      where: { ...publishedNewsWhere, ...monthRange(req.query.month), ...(subjectId ? { subjects: { some: { subjectId } } } : {}) },
      orderBy: [{ publishedAt: 'desc' }, { headlineEn: 'asc' }], take: limit,
      select: { id: true, headlineEn: true, summaryEn: true, importantFacts: true, caType: true, publishedAt: true, sourceName: true, subjects: { select: { subject: { select: { id: true, nameEn: true } } } } },
    });
    res.json({ success: true, data: items });
  } catch (error) { next(error); }
});

/** A shuffled quiz from AI-drafted practice questions on published articles. Answers are never included; check each with /practice/:id/check. */
router.get('/quiz', async (req, res, next) => {
  try {
    const subjectId = uuidParam(req.query.subjectId);
    const count = Math.min(Math.max(Number(req.query.count) || 10, 1), 30);
    const rows = await prisma.newsPracticeQuestion.findMany({
      where: { published: true, currentAffair: { ...publishedNewsWhere, ...monthRange(req.query.month), ...(subjectId ? { subjects: { some: { subjectId } } } : {}) } },
      take: 300, select: { id: true, format: true, questionEn: true, options: true, currentAffair: { select: { id: true, headlineEn: true } } },
    });
    for (let i = rows.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [rows[i], rows[j]] = [rows[j]!, rows[i]!]; }
    res.json({ success: true, data: rows.slice(0, count) });
  } catch (error) { next(error); }
});

/** Months that have published articles, newest first, with how many articles and practice questions each holds. Drives the month filter. */
router.get('/months', async (_req, res, next) => {
  try {
    const rows = await prisma.currentAffair.findMany({ where: publishedNewsWhere, select: { publishedAt: true, _count: { select: { practiceQuestions: { where: { published: true } } } } }, take: 20000 });
    const months = new Map<string, { month: string; articles: number; questions: number }>();
    for (const row of rows) {
      const key = row.publishedAt.toISOString().slice(0, 7);
      const entry = months.get(key) ?? months.set(key, { month: key, articles: 0, questions: 0 }).get(key)!;
      entry.articles++; entry.questions += row._count.practiceQuestions;
    }
    res.json({ success: true, data: [...months.values()].sort((a, b) => b.month.localeCompare(a.month)) });
  } catch (error) { next(error); }
});

router.get('/:id', async (req, res, next) => {
  try {
    const item = await prisma.currentAffair.findFirst({
      where: { id: req.params.id, ...publishedNewsWhere },
      select: { ...publicNewsSelect, examinations: { include: { examination: true } }, mappings: publicMapping, sourceText: true, practiceQuestions: { where: { published: true }, orderBy: { position: 'asc' }, select: { id: true, format: true, questionEn: true, options: true, aiDrafted: true } } },
    });
    if (!item) return res.status(404).json({ success: false, error: { message: 'Current affair not found' } });
    const { sourceText, ...article } = item;
    res.json({ success: true, data: withLicensedText(article, sourceText) });
  } catch (error) { next(error); }
});

/** Checks one answer to an AI-drafted practice question. The key is revealed only in the reply to an attempt, and only for published articles. */
router.post('/practice/:questionId/check', async (req, res, next) => {
  try {
    const { label } = z.object({ label: z.string().min(1).max(3) }).parse(req.body);
    const question = await prisma.newsPracticeQuestion.findFirst({ where: { id: z.string().uuid().parse(req.params.questionId), published: true, currentAffair: publishedNewsWhere } });
    if (!question) return res.status(404).json({ success: false, error: { message: 'Practice question not found' } });
    res.json({ success: true, data: { correct: label === question.correctLabel, correctLabel: question.correctLabel, explanationEn: question.explanationEn } });
  } catch (error) { next(error); }
});

router.get('/:id/related-pyqs', async (req, res, next) => {
  try {
    const mappings = await prisma.newsPYQMapping.findMany({
      where: { currentAffairId: req.params.id, currentAffair: publishedNewsWhere, ...publicMapping.where },
      select: publicMapping.select,
    });
    res.json({ success: true, data: mappings });
  } catch (error) { next(error); }
});

/**
 * Past questions that look like this article: tagged as current affairs, with the same kind and subject first, then the same kind, then the same subject.
 * Matching uses the saved tags only (no AI at request time). Student-safe projection: never the answer key.
 */
router.get('/:id/similar-pyqs', async (req, res, next) => {
  try {
    const article = await prisma.currentAffair.findFirst({ where: { id: z.string().uuid().parse(req.params.id), ...publishedNewsWhere }, select: { caType: true, subjects: { select: { subjectId: true } } } });
    if (!article) return res.status(404).json({ success: false, error: { message: 'Current affair not found' } });
    const subjectIds = article.subjects.map((row) => row.subjectId);
    const base = { ...publishedPyqWhere, currentAffairsLevel: { gte: 1 } };
    const tiers = [
      { reason: 'Same kind and subject', where: article.caType && subjectIds.length ? { ...base, currentAffairsType: article.caType, subjectId: { in: subjectIds } } : null },
      { reason: 'Same kind of item', where: article.caType ? { ...base, currentAffairsType: article.caType } : null },
      { reason: 'Same subject', where: subjectIds.length ? { ...base, subjectId: { in: subjectIds } } : null },
    ];
    const limit = 6;
    const picked: { reason: string; question: unknown }[] = [];
    const seen = new Set<string>();
    for (const tier of tiers) {
      if (!tier.where || picked.length >= limit) continue;
      const rows = await prisma.pYQQuestion.findMany({ where: { ...tier.where, id: { notIn: [...seen] } }, orderBy: [{ paper: { year: 'desc' } }, { questionNumber: 'asc' }], take: limit - picked.length, select: publicPyqSelect });
      for (const row of rows) { seen.add(row.id); picked.push({ reason: tier.reason, question: row }); }
    }
    res.json({ success: true, data: picked });
  } catch (error) { next(error); }
});

export default router;
