import { uuidParams } from '../../lib/uuidParams';
import { Router } from 'express';
import { z } from 'zod';
import type { AuthRequest } from '../../middleware/auth';
import { prisma } from '../../lib/prisma';
import { recordAudit } from '../audit/record';
import { approveInputSchema, approveItem, rejectInputSchema, rejectItem } from './approve';
import { approveArticleBatch, approveBatch, approveBatchInputSchema, articleBatchInputSchema, publishApproved, suggestionsForBatch } from './batch';
import { importDocumentSchema } from './format';
import { ImportError, stageImport } from './stage';

const router = uuidParams(Router());
const batchId = z.string().uuid();
const statusQuery = z.enum(['PENDING', 'APPROVED', 'REJECTED']).optional();

router.post('/', async (req, res, next) => {
  try {
    const doc = importDocumentSchema.parse(req.body);
    res.status(201).json({ success: true, data: await stageImport(doc, (req as AuthRequest).user!.id) });
  } catch (error) {
    if (error instanceof ImportError) return res.status(error.statusCode).json({ success: false, error: { message: error.message } });
    next(error);
  }
});

router.get('/', async (_req, res, next) => {
  try {
    const batches = await prisma.importBatch.findMany({ orderBy: { createdAt: 'desc' }, include: { createdBy: { select: { id: true, name: true, email: true } } } });
    const grouped = await prisma.importItem.groupBy({ by: ['batchId', 'status'], _count: { _all: true }, where: { batchId: { in: batches.map((batch) => batch.id) } } });
    const data = batches.map((batch) => {
      const counts = { PENDING: 0, APPROVED: 0, REJECTED: 0 };
      for (const row of grouped) if (row.batchId === batch.id) counts[row.status] = row._count._all;
      return { ...batch, counts };
    });
    res.json({ success: true, data });
  } catch (error) { next(error); }
});

router.get('/:batchId/items', async (req, res, next) => {
  try {
    const status = statusQuery.parse(req.query.status || undefined);
    const items = await prisma.importItem.findMany({ where: { batchId: batchId.parse(req.params.batchId), ...(status ? { status } : {}) }, orderBy: { position: 'asc' } });
    res.json({ success: true, data: items });
  } catch (error) { next(error); }
});

const itemId = z.string().uuid();

router.get('/:batchId/suggestions', async (req, res, next) => {
  try {
    res.json({ success: true, data: await suggestionsForBatch(batchId.parse(req.params.batchId)) });
  } catch (error) {
    if (error instanceof ImportError) return res.status(error.statusCode).json({ success: false, error: { message: error.message } });
    next(error);
  }
});

router.post('/:batchId/publish-approved', async (req, res, next) => {
  try {
    res.json({ success: true, data: await publishApproved(batchId.parse(req.params.batchId), (req as AuthRequest).user!.id) });
  } catch (error) {
    if (error instanceof ImportError) return res.status(error.statusCode).json({ success: false, error: { message: error.message } });
    next(error);
  }
});

router.post('/:batchId/approve-all', async (req, res, next) => {
  try {
    const id = batchId.parse(req.params.batchId);
    const isArticles = (await prisma.importBatch.findUnique({ where: { id }, select: { kind: true } }))?.kind === 'ARTICLE';
    const reviewerId = (req as AuthRequest).user!.id;
    const result = isArticles ? await approveArticleBatch(id, reviewerId, articleBatchInputSchema.parse(req.body ?? {})) : await approveBatch(id, reviewerId, approveBatchInputSchema.parse(req.body ?? {}));
    res.json({ success: true, data: result });
  } catch (error) {
    if (error instanceof ImportError) return res.status(error.statusCode).json({ success: false, error: { message: error.message } });
    next(error);
  }
});

router.post('/items/:itemId/approve', async (req, res, next) => {
  try {
    const id = itemId.parse(req.params.itemId);
    const actorId = (req as AuthRequest).user!.id;
    const result = await approveItem(id, actorId, approveInputSchema.parse(req.body ?? {}), {
      record: async (tx, { recordId }) => recordAudit(tx, { actorId, action: 'import.item.approve', entityType: 'import-item', entityId: id, metadata: { batchId: (await tx.importItem.findUniqueOrThrow({ where: { id }, select: { batchId: true } })).batchId, recordId } }),
    });
    res.json({ success: true, data: result });
  } catch (error) {
    if (error instanceof ImportError) return res.status(error.statusCode).json({ success: false, error: { message: error.message } });
    next(error);
  }
});

router.post('/items/:itemId/reject', async (req, res, next) => {
  try {
    const { note } = rejectInputSchema.parse(req.body ?? {});
    const id = itemId.parse(req.params.itemId);
    const actorId = (req as AuthRequest).user!.id;
    await rejectItem(id, actorId, note, async (tx) => recordAudit(tx, { actorId, action: 'import.item.reject', entityType: 'import-item', entityId: id, metadata: { batchId: (await tx.importItem.findUniqueOrThrow({ where: { id }, select: { batchId: true } })).batchId } }));
    res.json({ success: true });
  } catch (error) {
    if (error instanceof ImportError) return res.status(error.statusCode).json({ success: false, error: { message: error.message } });
    next(error);
  }
});

export default router;
