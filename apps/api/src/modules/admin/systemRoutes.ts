import { Router } from 'express';
import { prisma } from '../../lib/prisma';
import { editionFreshnessByPaper } from './insights/editionFreshness';

const router = Router();
const PLAIN_VERSION = /^[A-Za-z0-9._-]{1,64}$/;

/** The build the host says is running: APP_VERSION, else Render's commit id, shortened to 7 characters. Only a plain value is shown; anything else is "not available". */
export function buildVersion(env: NodeJS.ProcessEnv = process.env): string | null {
  const raw = (env.APP_VERSION || env.RENDER_GIT_COMMIT || '').trim();
  if (!PLAIN_VERSION.test(raw)) return null;
  return /^[0-9a-f]{40}$/i.test(raw) ? raw.slice(0, 7) : raw;
}

/**
 * How the system is right now, and nothing about the past: whether the database answers (and how long a trivial query took), how many migrations are applied,
 * the build version if the host provides one, and the latest import, edition and recorded admin change. No configuration, address or secret is returned.
 * Read-only. Mounted behind requireAuth and requireAdmin.
 */
router.get('/', async (_req, res, next) => {
  try {
    const started = performance.now();
    let database: { ok: boolean; roundTripMs: number | null };
    try { await prisma.$queryRaw`SELECT 1`; database = { ok: true, roundTripMs: Math.round(performance.now() - started) }; } catch { database = { ok: false, roundTripMs: null }; }
    const migrations = await prisma.$queryRaw<{ applied: bigint; latest: string | null }[]>`SELECT COUNT(*) AS applied, MAX(migration_name) AS latest FROM "_prisma_migrations" WHERE finished_at IS NOT NULL`
      .then(([row]) => (row ? { applied: Number(row.applied), latest: row.latest } : null), () => null);
    const now = new Date();
    const [batch, edition, change, freshness] = await Promise.all([
      prisma.importBatch.findFirst({ orderBy: { createdAt: 'desc' }, select: { createdAt: true, kind: true, itemCount: true } }),
      prisma.dailyEdition.findFirst({ orderBy: [{ editionDate: 'desc' }, { createdAt: 'desc' }], select: { editionDate: true, publicationStatus: true, source: { select: { name: true } } } }),
      prisma.auditLog.findFirst({ where: { action: { not: 'student.view' } }, orderBy: [{ at: 'desc' }, { id: 'desc' }], select: { at: true, action: true } }),
      editionFreshnessByPaper(now),
    ]);
    res.json({
      success: true,
      data: {
        asOf: now.toISOString(), database, migrations, version: buildVersion(),
        lastImport: batch ? { at: batch.createdAt.toISOString(), kind: batch.kind, items: batch.itemCount } : null,
        lastEdition: edition ? { editionDate: edition.editionDate.toISOString().slice(0, 10), source: edition.source.name, publicationStatus: edition.publicationStatus } : null,
        editionFreshness: freshness,
        lastAdminChange: change ? { at: change.at.toISOString(), action: change.action } : null,
      },
    });
  } catch (error) { next(error); }
});

export default router;
