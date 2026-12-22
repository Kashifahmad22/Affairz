import type { Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { cleanMetadata } from './metadata';

type Tx = Prisma.TransactionClient;
export type AuditEntry = { action: string; entityType: string; entityId?: string | null; metadata?: Record<string, unknown>; at?: Date };

/** Adds one audit row inside the caller's transaction, so the change and its record succeed or fail together. This module only inserts: there is no update or delete. */
export async function recordAudit(tx: Tx, entry: AuditEntry & { actorId: string | null }): Promise<void> {
  const metadata = cleanMetadata(entry.metadata);
  await tx.auditLog.create({ data: { actorId: entry.actorId, action: entry.action, entityType: entry.entityType, entityId: entry.entityId ?? null, ...(entry.at ? { at: entry.at } : {}), ...(metadata ? { metadata: metadata as Prisma.InputJsonValue } : {}) } });
}

/** Runs a change and records it in one transaction. `entry` (given after the change) is built from the change's result (for example the new id). If the change throws nothing is recorded; if the record cannot be written the change is rolled back. */
export function audited<T>(actor: { id: string }, change: (tx: Tx) => Promise<T>, entry: (result: T) => AuditEntry): Promise<T> {
  return prisma.$transaction(async (tx) => {
    const result = await change(tx);
    await recordAudit(tx, { actorId: actor.id, ...entry(result) });
    return result;
  });
}
