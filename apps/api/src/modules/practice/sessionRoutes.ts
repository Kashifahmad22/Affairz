import { uuidParams } from '../../lib/uuidParams';
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma';
import { monthRange } from '../../lib/monthRange';
import { optionalAuth, requireAuth, type AuthRequest } from '../../middleware/auth';
import { practicePyqSelect, publishedNewsWhere, publishedPyqWhere } from '../../lib/publicProjections';
import { mixedSplit, shuffled } from './sessionPlan';

const router = uuidParams(Router());
const FORMATS = ['SINGLE_CORRECT', 'MULTIPLE_STATEMENTS', 'ASSERTION_REASON', 'MATCH_FOLLOWING', 'CHRONOLOGY'] as const;
const uuid = (value: unknown) => (typeof value === 'string' && /^[0-9a-f-]{36}$/i.test(value) ? value : undefined);
type Option = { label: string; textEn: string };

/**
 * One practice set. `source` is PYQ (past questions), CA (AI-drafted current-affairs questions) or MIXED. Filters that do not apply to a
 * source are ignored for it: `year` and `caType`/`currentAffairs` narrow past questions, `month` narrows current affairs, `subjectId` and `format` narrow both.
 * Answers are never included. `count=0` only reports how many questions match.
 */
router.get('/session', optionalAuth, async (req, res, next) => {
  try {
    const source = (['PYQ', 'CA', 'MIXED'] as const).find((value) => value === req.query.source) ?? 'MIXED';
    const count = Math.min(Math.max(Math.floor(Number(req.query.count)) || 0, 0), 50);
    const year = Number(req.query.year);
    const format = FORMATS.find((value) => value === req.query.format);
    const subjectId = uuid(req.query.subjectId);
    const caType = typeof req.query.caType === 'string' && /^[A-Z_]{2,40}$/.test(req.query.caType) ? req.query.caType : undefined;
    const exclude = (typeof req.query.exclude === 'string' ? req.query.exclude.split(',') : []).filter((id) => /^(ca:)?[0-9a-f-]{36}$/i.test(id)).slice(0, 300);
    const skip = (prefixed: boolean) => exclude.filter((id) => id.startsWith('ca:') === prefixed).map((id) => id.replace(/^ca:/, ''));

    const pyqWhere = {
      verificationStatus: publishedPyqWhere.verificationStatus, publicationStatus: publishedPyqWhere.publicationStatus, format: format ?? { not: 'DESCRIPTIVE' as const },
      paper: { stage: 'PRELIMS' as const, ...(Number.isInteger(year) && year > 1900 ? { year } : {}) },
      ...(subjectId ? { subjectId } : {}), ...(caType ? { currentAffairsType: caType } : {}),
      ...(req.query.currentAffairs === 'true' ? { currentAffairsLevel: { gte: 1 } } : req.query.currentAffairs === 'false' ? { currentAffairsLevel: 0 } : {}),
      id: { notIn: skip(false) },
    };
    const caWhere = {
      published: true, id: { notIn: skip(true) }, ...(format ? { format } : {}),
      currentAffair: { ...publishedNewsWhere, ...monthRange(req.query.month), ...(subjectId ? { subjects: { some: { subjectId } } } : {}) },
    };
    const [pyqIds, caIds] = await Promise.all([
      source === 'CA' ? [] : prisma.pYQQuestion.findMany({ where: pyqWhere, select: { id: true }, take: 5000 }),
      source === 'PYQ' ? [] : prisma.newsPracticeQuestion.findMany({ where: caWhere, select: { id: true }, take: 5000 }),
    ]);
    const available = { pyq: pyqIds.length, ca: caIds.length };
    const plan = source === 'PYQ' ? { pyq: Math.min(count, available.pyq), ca: 0 } : source === 'CA' ? { pyq: 0, ca: Math.min(count, available.ca) } : mixedSplit(count, available.pyq, available.ca);
    if (count === 0) return res.json({ success: true, data: { available, questions: [] } });

    const pickedPyq = shuffled(pyqIds).slice(0, plan.pyq).map((row) => row.id);
    const pickedCa = shuffled(caIds).slice(0, plan.ca).map((row) => row.id);
    const [pyq, ca] = await Promise.all([
      pickedPyq.length ? prisma.pYQQuestion.findMany({ where: { id: { in: pickedPyq } }, select: practicePyqSelect }) : [],
      pickedCa.length ? prisma.newsPracticeQuestion.findMany({ where: { id: { in: pickedCa } }, select: { id: true, format: true, questionEn: true, options: true, currentAffair: { select: { id: true, headlineEn: true, publishedAt: true, subjects: { take: 1, select: { subject: { select: { nameEn: true } } } } } } } }) : [],
    ]);
    const questions = shuffled([
      ...pyq.map((q) => ({ kind: 'PYQ' as const, id: q.id, format: q.format, questionEn: q.questionEn, questionHi: q.questionHi, options: q.options.map((o) => ({ id: o.id, label: o.label, textEn: o.textEn, textHi: o.textHi })), subject: q.subject?.nameEn ?? null, paper: { year: q.paper.year, paperName: q.paper.paperName, answerKeyKind: q.paper.answerKeyKind } })),
      ...ca.map((q) => ({ kind: 'CA' as const, id: q.id, format: q.format, questionEn: q.questionEn, options: (q.options as Option[]).map((o) => ({ id: o.label, label: o.label, textEn: o.textEn })), subject: q.currentAffair.subjects[0]?.subject.nameEn ?? null, article: { id: q.currentAffair.id, headlineEn: q.currentAffair.headlineEn, publishedAt: q.currentAffair.publishedAt }, paper: { answerKeyKind: 'AI_DRAFTED' } })),
    ]);
    res.json({ success: true, data: { available, questions } });
  } catch (error) { next(error); }
});

/** Exam years that have published, practisable past questions, newest first. Drives the year filter. */
router.get('/years', async (_req, res, next) => {
  try {
    const papers = await prisma.pYQPaper.findMany({ where: { stage: 'PRELIMS', questions: { some: { ...publishedPyqWhere, format: { not: 'DESCRIPTIVE' } } } }, select: { year: true }, distinct: ['year'], orderBy: { year: 'desc' } });
    res.json({ success: true, data: papers.map((paper) => paper.year) });
  } catch (error) { next(error); }
});

const caAnswer = z.object({ questionId: z.string().uuid(), label: z.string().min(1).max(3).nullable() });

async function judgeCa(questionId: string, label: string | null) {
  const question = await prisma.newsPracticeQuestion.findFirst({ where: { id: questionId, published: true, currentAffair: publishedNewsWhere } });
  if (!question) return null;
  const labels = (question.options as Option[]).map((option) => option.label);
  if (label !== null && !labels.includes(label)) return 'bad-option' as const;
  const outcome = label === null ? 'skipped' as const : label === question.correctLabel ? 'correct' as const : 'wrong' as const;
  return { question, outcome };
}
const caReply = (question: { correctLabel: string; explanationEn: string }, outcome: 'correct' | 'wrong' | 'skipped', repeat: boolean) => ({
  isCorrect: outcome === 'correct', outcome, mode: 'PRACTICE' as const, points: outcome === 'correct' && !repeat ? 1 : 0, repeat, correctOptionId: question.correctLabel, explanationEn: question.explanationEn, scheme: null,
});

/** Checks one current-affairs answer without saving it, so students who are not signed in can still practise. */
router.post('/ca-check', async (req, res, next) => {
  try {
    const input = caAnswer.parse(req.body);
    const judged = await judgeCa(input.questionId, input.label);
    if (!judged) return res.status(404).json({ success: false, error: { message: 'Practice question not found' } });
    if (judged === 'bad-option') return res.status(400).json({ success: false, error: { message: 'Selected option does not belong to this question' } });
    res.json({ success: true, data: caReply(judged.question, judged.outcome, false) });
  } catch (error) { next(error); }
});

/** Saves one current-affairs answer. Like past questions, a question scores once (the first time it is answered). */
router.post('/ca-attempts', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const input = caAnswer.parse(req.body);
    const judged = await judgeCa(input.questionId, input.label);
    if (!judged) return res.status(404).json({ success: false, error: { message: 'Practice question not found' } });
    if (judged === 'bad-option') return res.status(400).json({ success: false, error: { message: 'Selected option does not belong to this question' } });
    const earlier = await prisma.newsQuestionAttempt.findMany({ where: { userId: req.user!.id, newsQuestionId: input.questionId }, select: { selectedLabel: true } });
    const repeat = input.label === null ? earlier.length > 0 : earlier.some((row) => row.selectedLabel !== null);
    const data = caReply(judged.question, judged.outcome, repeat);
    await prisma.newsQuestionAttempt.create({ data: { userId: req.user!.id, newsQuestionId: input.questionId, selectedLabel: input.label, isCorrect: judged.outcome === 'correct' ? true : judged.outcome === 'wrong' ? false : null, points: data.points } });
    res.status(201).json({ success: true, data });
  } catch (error) { next(error); }
});

export default router;
