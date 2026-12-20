import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, type AuthRequest } from '../../middleware/auth';
import { decodeCursor, loadMistakes } from './mistakes';

const router = Router();
const query = z.object({
  kind: z.enum(['PYQ', 'CA']).optional(),
  outcome: z.enum(['wrong', 'skipped']).optional(),
  subjectId: z.string().uuid().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursor: z.string().max(300).optional(),
});

/**
 * The signed-in student's open mistakes: questions whose latest saved attempt was wrong or skipped, newest first, past questions and
 * current-affairs questions together. Read-only. Questions use the shared practice view, so no answer, explanation or internal field is returned.
 */
router.get('/mistakes', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const input = query.parse(req.query);
    const cursor = input.cursor === undefined ? null : decodeCursor(input.cursor);
    if (input.cursor !== undefined && !cursor) return res.status(400).json({ success: false, error: { message: 'Invalid cursor' } });
    res.json({ success: true, data: await loadMistakes(req.user!.id, { kind: input.kind, outcome: input.outcome, subjectId: input.subjectId, limit: input.limit, cursor }) });
  } catch (error) { next(error); }
});

export default router;
