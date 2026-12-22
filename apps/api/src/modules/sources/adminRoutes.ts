import { uuidParams } from '../../lib/uuidParams';
import { Router } from 'express';
import { z } from 'zod';
import { httpUrl } from '../../lib/httpUrl';
import { prisma } from '../../lib/prisma';
import type { AuthRequest } from '../../middleware/auth';
import { audited } from '../audit/record';
import { fieldNames } from '../audit/metadata';

const router = uuidParams(Router());
const id = z.string().uuid();
const sourceSchema = z.object({
  name: z.string().trim().min(1).max(200),
  kind: z.enum(['NEWSPAPER_EDITORIAL', 'NEWS_REPORT', 'GOVERNMENT', 'MAGAZINE', 'OFFICIAL_COMMISSION', 'OTHER']),
  homepageUrl: httpUrl.optional().nullable(),
  language: z.enum(['EN', 'HI']).optional(),
  displayPolicy: z.enum(['SUMMARY_WITH_LINK', 'FULL_TEXT_LICENSED']).optional(),
});

router.get('/', async (_req, res, next) => { try { res.json({ success: true, data: await prisma.source.findMany({ orderBy: { name: 'asc' } }) }); } catch (error) { next(error); } });
router.post('/', async (req, res, next) => {
  try {
    const data = sourceSchema.parse(req.body);
    const source = await audited((req as AuthRequest).user!, (tx) => tx.source.create({ data }), (created) => ({ action: 'source.create', entityType: 'source', entityId: created.id, metadata: { kind: created.kind } }));
    res.status(201).json({ success: true, data: source });
  } catch (error) { next(error); }
});
router.patch('/:id', async (req, res, next) => {
  try {
    const data = sourceSchema.partial().extend({ active: z.boolean().optional() }).parse(req.body);
    const sourceId = id.parse(req.params.id);
    const source = await audited((req as AuthRequest).user!, (tx) => tx.source.update({ where: { id: sourceId }, data }), () => ({ action: 'source.update', entityType: 'source', entityId: sourceId, metadata: { fields: fieldNames(data) } }));
    res.json({ success: true, data: source });
  } catch (error) { next(error); }
});
export default router;
