import { uuidParams } from '../../lib/uuidParams';
import { Router } from 'express';
import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../lib/prisma';
import { optionalAuth, requireAuth, type AuthRequest } from '../../middleware/auth';
import { buildProgress } from './progress';
import { loadAttemptRows } from './attemptRows';
import { pointsFor, schemeOf, type Mode, type Outcome } from './scoring';
import { practicePyqSelect, publicPyqSelect, publishedPyqWhere } from '../../lib/publicProjections';

import sessionRoutes from './sessionRoutes';
import mistakesRoutes from './mistakesRoutes';
import { practiceWhere } from '../../lib/practiceQuestionView';

const router = uuidParams(Router());
router.use(sessionRoutes);
router.use(mistakesRoutes);
const attempt = z.object({ pyqQuestionId: z.string().uuid(), selectedOptionId: z.string().uuid().nullable(), mode: z.enum(['PYQ', 'PRACTICE']).default('PRACTICE') });
const uuid = (value: unknown) => (typeof value === 'string' && /^[0-9a-f-]{36}$/i.test(value) ? value : undefined);

/** Judges an answer against the key. No key means the answer cannot be judged and never scores. A null selection is a skip. */
function judge(question: { correctOptionId: string | null; options: { id: string }[] }, selectedOptionId: string | null): Outcome {
  if (selectedOptionId === null) return 'skipped';
  if (!question.options.some((option) => option.id === selectedOptionId)) throw new HttpError(400, 'Selected option does not belong to this question');
  if (!question.correctOptionId) return 'unscored';
  return selectedOptionId === question.correctOptionId ? 'correct' : 'wrong';
}
class HttpError extends Error { constructor(readonly status: number, message: string) { super(message); } }
const reply = (outcome: Outcome, mode: Mode, scheme: ReturnType<typeof schemeOf>, question: { correctOptionId: string | null; explanationEn: string | null; explanationHi: string | null }) => ({
  isCorrect: outcome === 'correct', outcome, mode, points: pointsFor(mode, outcome, scheme), correctOptionId: question.correctOptionId, explanationEn: question.explanationEn, explanationHi: question.explanationHi,
  scheme: scheme && mode === 'PYQ' ? { marksPerQuestion: scheme.marksPerQuestion, negativeMarks: scheme.negativeMarks } : null,
});
/** One fixed order for the list (newest paper, then question number, then id as the tie-break) so pages never repeat or skip a question. Same order as /next. */
const practiceListOrder = [{ paper: { year: 'desc' } }, { questionNumber: 'asc' }, { id: 'asc' }] as const satisfies Prisma.PYQQuestionOrderByWithRelationInput[];
const withPaper = { options: { select: { id: true } }, paper: { select: { marksPerQuestion: true, negativeMarks: true } } } as const;

router.get('/questions', async (req, res, next) => {
  try {
    const page = Math.max(Number(req.query.page) || 1, 1);
    const pageSize = Math.min(Math.max(Number(req.query.pageSize) || 10, 1), 50);
    const [data, total] = await Promise.all([
      prisma.pYQQuestion.findMany({ where: practiceWhere, orderBy: practiceListOrder, skip: (page - 1) * pageSize, take: pageSize, select: practicePyqSelect }),
      prisma.pYQQuestion.count({ where: practiceWhere }),
    ]);
    res.json({ success: true, data, meta: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } });
  } catch (error) { next(error); }
});

/** Checks one answer without saving anything, so students who are not signed in can still practise. The key is revealed only in this reply. */
router.post('/check', async (req, res, next) => {
  try {
    const input = attempt.parse(req.body);
    const question = await prisma.pYQQuestion.findFirst({ where: { id: input.pyqQuestionId, ...practiceWhere }, include: withPaper });
    if (!question) return res.status(404).json({ success: false, error: { message: 'Practice question not found' } });
    res.json({ success: true, data: reply(judge(question, input.selectedOptionId), input.mode, schemeOf(question.paper), question) });
  } catch (error) { if (error instanceof HttpError) return res.status(error.status).json({ success: false, error: { message: error.message } }); next(error); }
});

/** Saves and scores one attempt. A null selection is a skip: it is saved, scores nothing and costs nothing. */
router.post('/attempts', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const input = attempt.parse(req.body);
    const question = await prisma.pYQQuestion.findFirst({ where: { id: input.pyqQuestionId, ...practiceWhere }, include: withPaper });
    if (!question) return res.status(404).json({ success: false, error: { message: 'Practice question not found' } });
    const outcome = judge(question, input.selectedOptionId);
    // A question scores once per mode (the first time it is answered), so a later try earns no marks. Same rule as the profile.
    const earlier = await prisma.questionAttempt.findMany({ where: { userId: req.user!.id, pyqQuestionId: question.id, mode: input.mode }, select: { selectedOptionId: true } });
    const repeat = input.selectedOptionId === null ? earlier.length > 0 : earlier.some((row) => row.selectedOptionId !== null);
    const data = { ...reply(outcome, input.mode, schemeOf(question.paper), question), repeat };
    if (repeat) data.points = 0;
    const saved = await prisma.questionAttempt.create({ data: { userId: req.user!.id, pyqQuestionId: question.id, selectedOptionId: input.selectedOptionId, isCorrect: outcome === 'correct' ? true : outcome === 'wrong' ? false : null, mode: input.mode, points: data.points } });
    res.status(201).json({ success: true, data: { attempt: saved, ...data } });
  } catch (error) { if (error instanceof HttpError) return res.status(error.status).json({ success: false, error: { message: error.message } }); next(error); }
});

/** The next question for the "solve" flow: filters as on the PYQ list, skipping what the student already attempted in PYQ mode and what they saw this session. */
router.get('/next', optionalAuth, async (req: AuthRequest, res, next) => {
  try {
    const year = Number(req.query.year);
    const caType = typeof req.query.caType === 'string' && /^[A-Z_]{2,40}$/.test(req.query.caType) ? req.query.caType : undefined;
    const format = (['SINGLE_CORRECT', 'MULTIPLE_STATEMENTS', 'ASSERTION_REASON', 'MATCH_FOLLOWING', 'CHRONOLOGY'] as const).find((value) => value === req.query.format);
    const currentAffairs = req.query.currentAffairs === 'true' ? { currentAffairsLevel: { gte: 1 } } : req.query.currentAffairs === 'false' ? { currentAffairsLevel: 0 } : {};
    const seen = (typeof req.query.exclude === 'string' ? req.query.exclude.split(',') : []).map(uuid).filter((id): id is string => Boolean(id)).slice(0, 300);
    const done = req.user ? (await prisma.questionAttempt.findMany({ where: { userId: req.user.id, mode: 'PYQ' }, select: { pyqQuestionId: true }, distinct: ['pyqQuestionId'], take: 5000 })).map((row) => row.pyqQuestionId) : [];
    const where = { ...practiceWhere, paper: { stage: 'PRELIMS' as const, ...(Number.isInteger(year) && year > 1900 ? { year } : {}) }, ...(format ? { format } : {}), ...(uuid(req.query.subjectId) ? { subjectId: uuid(req.query.subjectId) } : {}), ...(caType ? { currentAffairsType: caType } : {}), ...currentAffairs, id: { notIn: [...seen, ...done] } };
    const [question, remaining] = await Promise.all([
      prisma.pYQQuestion.findFirst({ where, orderBy: [{ paper: { year: 'desc' } }, { questionNumber: 'asc' }, { id: 'asc' }], select: { ...practicePyqSelect, paper: { select: { ...practicePyqSelect.paper.select, marksPerQuestion: true, negativeMarks: true } } } }),
      prisma.pYQQuestion.count({ where }),
    ]);
    const { paper, ...rest } = (question ?? {}) as { paper?: { marksPerQuestion: number | null; negativeMarks: number | null } & Record<string, unknown> };
    res.json({ success: true, data: question ? { question: { ...rest, paper }, scheme: schemeOf(paper!), remaining } : { question: null, scheme: null, remaining: 0 } });
  } catch (error) { next(error); }
});

router.get('/attempts', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const attempts = await prisma.questionAttempt.findMany({ where: { userId: req.user!.id }, orderBy: { createdAt: 'desc' }, include: { pyqQuestion: { select: publicPyqSelect } } });
    res.json({ success: true, data: attempts });
  } catch (error) { next(error); }
});

router.get('/stats', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const [total, correct] = await Promise.all([
      prisma.questionAttempt.count({ where: { userId: req.user!.id } }),
      prisma.questionAttempt.count({ where: { userId: req.user!.id, isCorrect: true } }),
    ]);
    res.json({ success: true, data: { total, correct, accuracy: total ? Math.round((correct / total) * 100) : 0 } });
  } catch (error) { next(error); }
});

/** Everything the profile dashboard shows: totals, marks by mode, streak, one entry per active day, subject breakdown and recent answers. */
router.get('/progress', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const offset = Math.min(Math.max(Math.round(Number(req.query.tzOffset)), -840), 840);
    const { rows, truncated } = await loadAttemptRows(req.user!.id);
    // `truncated` appears only when the safety ceiling was reached, so every other response is exactly what it was.
    res.json({ success: true, data: { ...buildProgress(rows, Number.isFinite(offset) ? offset : 330), ...(truncated ? { truncated: true } : {}) } });
  } catch (error) { next(error); }
});

export default router;
