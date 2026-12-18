import { uuidParams } from '../../lib/uuidParams';
import { Router } from 'express';
import { z } from 'zod';
import { httpUrl } from '../../lib/httpUrl';
import { prisma } from '../../lib/prisma';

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
router.post('/', async (req, res, next) => { try { const data = sourceSchema.parse(req.body); res.status(201).json({ success: true, data: await prisma.source.create({ data }) }); } catch (error) { next(error); } });
router.patch('/:id', async (req, res, next) => {
  try {
    const data = sourceSchema.partial().extend({ active: z.boolean().optional() }).parse(req.body);
    res.json({ success: true, data: await prisma.source.update({ where: { id: id.parse(req.params.id) }, data }) });
  } catch (error) { next(error); }
});
export default router;
