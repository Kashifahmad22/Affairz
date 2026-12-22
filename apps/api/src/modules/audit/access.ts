import { prisma } from '../../lib/prisma';

const REPEAT_WINDOW_MS = 10 * 60 * 1000;

/**
 * Records that an admin opened an account's personal data (full e-mail address, answer history). One row per admin, account and kind of view in any 10 minutes, so
 * a screen that re-reads itself does not flood the log. Call it only after the account was found and the request is going to succeed.
 */
export async function recordStudentView(actorId: string, studentId: string, view: 'summary' | 'answers'): Promise<void> {
  const recent = await prisma.auditLog.findFirst({
    where: { actorId, action: 'student.view', entityId: studentId, metadata: { path: ['view'], equals: view }, at: { gte: new Date(Date.now() - REPEAT_WINDOW_MS) } },
    select: { id: true },
  });
  if (recent) return;
  await prisma.auditLog.create({ data: { actorId, action: 'student.view', entityType: 'user', entityId: studentId, metadata: { view } } });
}
