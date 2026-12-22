import { Router } from 'express';
import { buildContent } from './content';
import { buildLearning } from './learning';
import { buildOverview } from './overview';
import { parseWindow } from './window';

const router = Router();

/** Aggregate-only admin figures. Mounted behind requireAuth and requireAdmin. Read-only: nothing here writes. */
router.get('/overview', async (req, res, next) => {
  try {
    const days = parseWindow(req.query.window);
    if (typeof days !== 'number') return res.status(400).json({ success: false, error: { message: days.error } });
    res.json({ success: true, data: await buildOverview(new Date(), days) });
  } catch (error) { next(error); }
});

router.get('/learning', async (req, res, next) => {
  try {
    const days = parseWindow(req.query.window);
    if (typeof days !== 'number') return res.status(400).json({ success: false, error: { message: days.error } });
    res.json({ success: true, data: await buildLearning(new Date(), days) });
  } catch (error) { next(error); }
});

router.get('/content', async (_req, res, next) => {
  try { res.json({ success: true, data: await buildContent(new Date()) }); } catch (error) { next(error); }
});

export default router;
