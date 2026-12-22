import { PrismaClient } from '@prisma/client';

/**
 * Test runs create short-lived admin accounts, and the app now records their actions. Their accounts are deleted at the end of each test file, so this removes the
 * audit rows left pointing at accounts that no longer exist once the whole run is over. Test runs only; the app never deletes an audit row.
 */
export default function setup() {
  return async () => {
    const prisma = new PrismaClient();
    try { await prisma.$executeRaw`DELETE FROM "AuditLog" WHERE "actorId" IS NOT NULL AND "actorId" NOT IN (SELECT "id" FROM "User")`; } finally { await prisma.$disconnect(); }
  };
}
