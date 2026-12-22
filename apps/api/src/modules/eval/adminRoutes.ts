import { uuidParams } from '../../lib/uuidParams';
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma';
import { audited, recordAudit } from '../audit/record';
import type { AuthRequest } from '../../middleware/auth';

const router = uuidParams(Router());
const id = z.string().uuid();
const judgmentBody = z.object({
  currentAffairId: id,
  pyqQuestionId: id,
  label: z.enum(['HIGH', 'MEDIUM', 'LOW', 'NOT_RELATED']),
  note: z.string().max(1000).optional(),
});
const runBody = z.object({
  kind: z.enum(['LINKING', 'BACKTEST']),
  method: z.string().trim().min(1).max(200),
  params: z.record(z.unknown()),
  gitSha: z.string().max(100).optional(),
  datasetSummary: z.record(z.unknown()),
  metrics: z.record(z.unknown()),
  misses: z.array(z.record(z.unknown())).max(2000),
});

router.put('/judgments', async (req: AuthRequest, res, next) => {
  try {
    const input = judgmentBody.parse(req.body);
    const key = { currentAffairId_pyqQuestionId: { currentAffairId: input.currentAffairId, pyqQuestionId: input.pyqQuestionId } };
    const data = { label: input.label, note: input.note ?? null, judgedById: req.user!.id, judgedAt: new Date() };
    const judgment = await prisma.$transaction(async (tx) => {
      if (input.label === 'NOT_RELATED') await tx.newsPYQMapping.deleteMany({ where: { currentAffairId: input.currentAffairId, pyqQuestionId: input.pyqQuestionId } });
      const saved = await tx.evalJudgment.upsert({ where: key, create: { currentAffairId: input.currentAffairId, pyqQuestionId: input.pyqQuestionId, ...data }, update: data });
      await recordAudit(tx, { actorId: req.user!.id, action: 'eval.judgment.save', entityType: 'eval-judgment', entityId: input.currentAffairId, metadata: { pyqQuestionId: input.pyqQuestionId, label: input.label } });
      return saved;
    });
    res.json({ success: true, data: judgment });
  } catch (error) { next(error); }
});

router.get('/judgments', async (req, res, next) => {
  try {
    const currentAffairId = id.parse(req.query.currentAffairId);
    res.json({ success: true, data: await prisma.evalJudgment.findMany({ where: { currentAffairId }, orderBy: { judgedAt: 'desc' } }) });
  } catch (error) { next(error); }
});

const joinText = (parts: (string | null | undefined)[]) => parts.filter((p): p is string => Boolean(p)).join('\n');

router.get('/export', async (_req, res, next) => {
  try {
    const [news, questions, judgments] = await Promise.all([
      prisma.currentAffair.findMany({ where: { status: 'VERIFIED' }, orderBy: { publishedAt: 'asc' }, include: { subjects: true, topics: true } }),
      prisma.pYQQuestion.findMany({ where: { verificationStatus: 'VERIFIED' }, include: { paper: true, options: { orderBy: { label: 'asc' } } } }),
      prisma.evalJudgment.findMany({ where: { currentAffair: { status: 'VERIFIED' }, pyqQuestion: { verificationStatus: 'VERIFIED' } }, select: { currentAffairId: true, pyqQuestionId: true, label: true } }),
    ]);
    res.json({
      success: true,
      data: {
        articles: news.map((a) => ({
          id: a.id,
          publishedAt: a.publishedAt,
          contentKind: a.contentKind,
          subjectIds: a.subjects.map((s) => s.subjectId),
          topicIds: a.topics.map((t) => t.topicId),
          text: joinText([a.headlineEn, a.headlineHi, a.summaryEn, a.summaryHi, a.contentEn, a.contentHi, a.sourceText]),
        })),
        questions: questions.map((q) => ({
          id: q.id,
          stage: q.paper.stage,
          year: q.paper.year,
          heldOn: q.paper.heldOn,
          paperCode: q.paper.paperCode,
          format: q.format,
          subjectId: q.subjectId,
          topicId: q.topicId,
          textEn: joinText([q.questionEn, ...q.options.map((o) => o.textEn)]),
          textHi: joinText([q.questionHi, ...q.options.map((o) => o.textHi)]),
        })),
        judgments,
      },
    });
  } catch (error) { next(error); }
});

router.post('/runs', async (req, res, next) => {
  try {
    const { misses, params, datasetSummary, metrics, ...rest } = runBody.parse(req.body);
    const run = await audited((req as AuthRequest).user!, (tx) => tx.evalRun.create({
      data: { ...rest, params: params as object, datasetSummary: datasetSummary as object, metrics: metrics as object, misses: { create: misses.map((detail) => ({ detail: detail as object })) } },
      select: { id: true },
    }), (created) => ({ action: 'eval.run.create', entityType: 'eval-run', entityId: created.id, metadata: { kind: rest.kind, misses: misses.length } }));
    res.status(201).json({ success: true, data: { id: run.id } });
  } catch (error) { next(error); }
});

router.get('/runs', async (req, res, next) => {
  try {
    const kind = z.enum(['LINKING', 'BACKTEST']).optional().parse(req.query.kind);
    res.json({ success: true, data: await prisma.evalRun.findMany({ where: kind ? { kind } : {}, orderBy: { createdAt: 'desc' } }) });
  } catch (error) { next(error); }
});

router.get('/runs/:id', async (req, res, next) => {
  try {
    const run = await prisma.evalRun.findUnique({ where: { id: id.parse(req.params.id) }, include: { misses: true } });
    if (!run) return res.status(404).json({ success: false, error: { message: 'Evaluation run not found' } });
    res.json({ success: true, data: run });
  } catch (error) { next(error); }
});

export default router;
