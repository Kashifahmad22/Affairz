/**
 * Removes everything the audit seed created and nothing else: records are recognised by the [AUDIT TEST] / "AUDIT TEST - " labels,
 * the two audit accounts and the import batches they created. Real papers, articles, sources and users are never matched.
 * Add --accounts to also delete the two audit accounts (their attempts and bookmarks go with them).
 */
import './env';
import { PrismaClient } from '@prisma/client';
import { AUDIT_USERS, PAPER_MARK, SOURCE_PREFIX, TAG, assertSafeTarget } from './lib';

async function main() {
  assertSafeTarget(process.env.DATABASE_URL);
  const prisma = new PrismaClient({ datasourceUrl: process.env.DATABASE_URL });
  const users = await prisma.user.findMany({ where: { email: { in: AUDIT_USERS.map((u) => u.email) } }, select: { id: true } });
  const ids = users.map((u) => u.id);
  const counts: Record<string, number> = {};
  const run = async (label: string, work: Promise<{ count: number }>) => { counts[label] = (await work).count; };
  await run('daily editions', prisma.dailyEdition.deleteMany({ where: { OR: [{ source: { name: { startsWith: SOURCE_PREFIX } } }, { editionLabel: { startsWith: TAG } }] } }));
  await run('articles', prisma.currentAffair.deleteMany({ where: { OR: [{ headlineEn: { startsWith: TAG } }, { source: { name: { startsWith: SOURCE_PREFIX } } }] } }));
  await run('synthetic papers (questions/options cascade)', prisma.pYQPaper.deleteMany({ where: { paperName: { contains: PAPER_MARK } } }));
  await run('import batches', prisma.importBatch.deleteMany({ where: { OR: [{ createdById: { in: ids } }, { fileName: { startsWith: 'audit-test-' } }] } }));
  await run('evaluation runs', prisma.evalRun.deleteMany({ where: { method: { startsWith: TAG } } }));
  await run('eval judgments by audit admin', prisma.evalJudgment.deleteMany({ where: { judgedById: { in: ids } } }));
  await run('sources', prisma.source.deleteMany({ where: { name: { startsWith: SOURCE_PREFIX } } }));
  await run('audit subjects/topics', prisma.subject.deleteMany({ where: { nameEn: { startsWith: SOURCE_PREFIX } } }));
  if (process.argv.includes('--accounts')) await run('audit accounts', prisma.user.deleteMany({ where: { id: { in: ids } } }));
  else {
    await run('student attempts', prisma.questionAttempt.deleteMany({ where: { userId: { in: ids } } }));
    await run('student news attempts', prisma.newsQuestionAttempt.deleteMany({ where: { userId: { in: ids } } }));
    await run('student bookmarks', prisma.userBookmark.deleteMany({ where: { userId: { in: ids } } }));
    await run('student article bookmarks', prisma.currentAffairBookmark.deleteMany({ where: { userId: { in: ids } } }));
  }
  console.log('Removed:', counts);
  await prisma.$disconnect();
}
main().catch((error) => { console.error(error instanceof Error ? error.message : error); process.exitCode = 1; });
