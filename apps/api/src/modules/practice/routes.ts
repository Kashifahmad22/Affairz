import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma';
import { requireAuth, type AuthRequest } from '../../middleware/auth';
import { practicePyqSelect, publicPyqSelect, publishedPyqWhere } from '../../lib/publicProjections';

const router = Router();
const practiceWhere = { ...publishedPyqWhere, format: { not: 'DESCRIPTIVE' }, paper: { stage: 'PRELIMS' } } as const;
const attempt = z.object({ pyqQuestionId: z.string().uuid(), selectedOptionId: z.string().uuid().nullable() });

router.get('/questions', async (req, res, next) => {
  try {
    const page = Math.max(Number(req.query.page) || 1, 1);
    const pageSize = Math.min(Math.max(Number(req.query.pageSize) || 10, 1), 50);
    const [data, total] = await Promise.all([
      prisma.pYQQuestion.findMany({ where: practiceWhere, skip: (page - 1) * pageSize, take: pageSize, select: practicePyqSelect }),
      prisma.pYQQuestion.count({ where: practiceWhere }),
    ]);
    res.json({ success: true, data, meta: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } });
  } catch (error) { next(error); }
});

/** Checks one answer without saving anything, so students who are not signed in can still practise. The key is revealed only in this reply. */
router.post('/check', async (req, res, next) => {
  try {
    const input = attempt.parse(req.body);
    const question = await prisma.pYQQuestion.findFirst({ where: { id: input.pyqQuestionId, ...practiceWhere }, include: { options: { select: { id: true } } } });
    if (!question) return res.status(404).json({ success: false, error: { message: 'Practice question not found' } });
    if (input.selectedOptionId && !question.options.some((option) => option.id === input.selectedOptionId)) {
      return res.status(400).json({ success: false, error: { message: 'Selected option does not belong to this question' } });
    }
    const isCorrect = Boolean(input.selectedOptionId && question.correctOptionId && input.selectedOptionId === question.correctOptionId);
    res.json({ success: true, data: { isCorrect, correctOptionId: question.correctOptionId, explanationEn: question.explanationEn, explanationHi: question.explanationHi } });
  } catch (error) { next(error); }
});

router.post('/attempts', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const input = attempt.parse(req.body);
    const question = await prisma.pYQQuestion.findFirst({ where: { id: input.pyqQuestionId, ...practiceWhere }, include: { options: { select: { id: true } } } });
    if (!question) return res.status(404).json({ success: false, error: { message: 'Practice question not found' } });
    if (input.selectedOptionId && !question.options.some((option) => option.id === input.selectedOptionId)) {
      return res.status(400).json({ success: false, error: { message: 'Selected option does not belong to this question' } });
    }
    const isCorrect = Boolean(input.selectedOptionId && question.correctOptionId && input.selectedOptionId === question.correctOptionId);
    const saved = await prisma.questionAttempt.create({ data: { userId: req.user!.id, pyqQuestionId: question.id, selectedOptionId: input.selectedOptionId, isCorrect } });
    res.status(201).json({ success: true, data: { attempt: saved, isCorrect, correctOptionId: question.correctOptionId, explanationEn: question.explanationEn, explanationHi: question.explanationHi } });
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

export default router;
