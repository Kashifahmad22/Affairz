import { Router } from 'express';
import { buildContent } from './content';
import { buildLearning } from './learning';
import { buildNeverAttempted } from './neverAttempted';
import { buildQuestions, type Kind, type Sort } from './questions';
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

const KINDS = ['pyq', 'practice'] as const;
const SORTS = ['missed', 'attempts', 'worth-checking'] as const;
const bad = (message: string) => ({ success: false, error: { message } });
/** kind, limit (1 to 100, default 50) and the page token, checked the same way for both question lists. */
function listQuery(query: Record<string, unknown>) {
  const kind = query.kind === undefined ? 'pyq' : query.kind;
  if (!KINDS.includes(kind as Kind)) return { error: 'kind must be pyq or practice.' } as const;
  const raw = query.limit === undefined ? 50 : Number(query.limit);
  if (!Number.isInteger(raw) || raw < 1 || raw > 100) return { error: 'limit must be a whole number from 1 to 100.' } as const;
  if (query.cursor !== undefined && typeof query.cursor !== 'string') return { error: 'The page token is not valid.' } as const;
  return { error: undefined, kind: kind as Kind, limit: raw, cursor: query.cursor as string | undefined } as const;
}

router.get('/questions', async (req, res, next) => {
  try {
    const q = listQuery(req.query);
    if (q.error !== undefined) return res.status(400).json(bad(q.error));
    const sort = req.query.sort === undefined ? 'missed' : req.query.sort;
    if (!SORTS.includes(sort as Sort)) return res.status(400).json(bad('sort must be missed, attempts or worth-checking.'));
    const out = await buildQuestions(q.kind, sort as Sort, q.limit, q.cursor);
    if (out.error !== undefined) return res.status(400).json(bad(out.error));
    res.json({ success: true, data: out.data, meta: { limit: q.limit, nextCursor: out.nextCursor } });
  } catch (error) { next(error); }
});

router.get('/questions/never-attempted', async (req, res, next) => {
  try {
    const q = listQuery(req.query);
    if (q.error !== undefined) return res.status(400).json(bad(q.error));
    const out = await buildNeverAttempted(q.kind, q.limit, q.cursor);
    if (out.error !== undefined) return res.status(400).json(bad(out.error));
    res.json({ success: true, data: out.data, meta: { limit: q.limit, nextCursor: out.nextCursor } });
  } catch (error) { next(error); }
});

export default router;
