import type { ImportBatch, Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { contentHash } from './contentHash';
import type { ImportDocument } from './format';

export class ImportError extends Error {
  constructor(message: string, readonly statusCode = 400) { super(message); }
}

export async function stageImport(doc: ImportDocument, userId: string): Promise<{ batch: ImportBatch; flaggedDuplicates: number }> {
  return prisma.$transaction(async (tx) => {
    const duplicates: (string | null)[] = doc.items.map(() => null);
    if (doc.kind === 'ARTICLE') {
      const source = await tx.source.findFirst({ where: { name: { equals: doc.source.name, mode: 'insensitive' } } });
      if (!source) throw new ImportError(`Unknown source "${doc.source.name}"`);
    } else {
      const hashes = doc.items.map((item) => contentHash((item.questionEn ?? item.questionHi) as string));
      const existing = await tx.pYQQuestion.findMany({ where: { contentHash: { in: hashes } }, select: { id: true, contentHash: true }, orderBy: { id: 'asc' } });
      const byHash = new Map<string, string>();
      for (const row of existing) if (row.contentHash && !byHash.has(row.contentHash)) byHash.set(row.contentHash, row.id);
      hashes.forEach((hash, index) => { duplicates[index] = byHash.get(hash) ?? null; });
    }
    const batch = await tx.importBatch.create({ data: { kind: doc.kind, formatVersion: doc.formatVersion, fileName: doc.file?.name, fileSha256: doc.file?.sha256, toolVersion: doc.toolVersion, createdById: userId, itemCount: doc.items.length } });
    await tx.importItem.createMany({
      data: doc.items.map((item, position) => ({ batchId: batch.id, position, payload: item as Prisma.InputJsonValue, duplicateOfQuestionId: duplicates[position] })),
    });
    return { batch, flaggedDuplicates: duplicates.filter(Boolean).length };
  });
}
