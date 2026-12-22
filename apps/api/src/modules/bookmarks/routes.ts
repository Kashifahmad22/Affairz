import { uuidParams } from '../../lib/uuidParams';
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma';
import { requireAuth, type AuthRequest } from '../../middleware/auth';
import { withOrderedSubjects } from '../../lib/subjectAttribution';
import { publicNewsSelect, publicPyqSelect, publishedNewsWhere, publishedPyqWhere } from '../../lib/publicProjections';

const router = uuidParams(Router());
const body = z.object({ type: z.enum(['news', 'pyq']), id: z.string().uuid() });
const notFound = { success: false, error: { message: 'Content not found' } };

// Bookmarks only ever surface content that is still published; archived items drop out of the list.
router.get('/', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const userId = req.user!.id;
    const [news, pyqs] = await Promise.all([
      prisma.currentAffairBookmark.findMany({ where: { userId, currentAffair: publishedNewsWhere }, orderBy: { createdAt: 'desc' }, include: { currentAffair: { select: publicNewsSelect } } }),
      prisma.userBookmark.findMany({ where: { userId, pyqQuestion: publishedPyqWhere }, orderBy: { createdAt: 'desc' }, include: { pyqQuestion: { select: publicPyqSelect } } }),
    ]);
    res.json({ success: true, data: { news: news.map((row) => ({ ...row, currentAffair: withOrderedSubjects(row.currentAffair) })), pyqs } });
  } catch (error) { next(error); }
});

router.post('/', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const input = body.parse(req.body);
    const userId = req.user!.id;
    if (input.type === 'news') {
      if (!(await prisma.currentAffair.count({ where: { id: input.id, ...publishedNewsWhere } }))) return res.status(404).json(notFound);
      const bookmark = await prisma.currentAffairBookmark.create({ data: { userId, currentAffairId: input.id } });
      return res.status(201).json({ success: true, data: bookmark });
    }
    if (!(await prisma.pYQQuestion.count({ where: { id: input.id, ...publishedPyqWhere } }))) return res.status(404).json(notFound);
    const bookmark = await prisma.userBookmark.create({ data: { userId, pyqQuestionId: input.id } });
    res.status(201).json({ success: true, data: bookmark });
  } catch (error) { next(error); }
});

router.delete('/:type/:id', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const type = z.enum(['news', 'pyq']).parse(req.params.type);
    const id = z.string().uuid().parse(req.params.id);
    const userId = req.user!.id;
    if (type === 'news') await prisma.currentAffairBookmark.delete({ where: { userId_currentAffairId: { userId, currentAffairId: id } } });
    else await prisma.userBookmark.delete({ where: { userId_pyqQuestionId: { userId, pyqQuestionId: id } } });
    res.status(204).send();
  } catch (error) { next(error); }
});

export default router;
