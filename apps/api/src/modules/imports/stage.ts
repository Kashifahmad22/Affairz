import type { ImportBatch, Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { contentHash } from './contentHash';
import type { ImportDocument } from './format';

/** Reserved payload key holding the document-level context (paper/file/source) an item needs at approval time. */
export const CONTEXT_KEY = '_context';

export type ItemContext =
  | { kind: 'PYQ'; paper: Extract<ImportDocument, { kind: 'PYQ' }>['paper']; file?: { name: string; sha256: string } }
  | { kind: 'ARTICLE'; sourceName: string; file?: { name: string; sha256: string } };

function contextFor(doc: ImportDocument): ItemContext {
  return doc.kind === 'PYQ' ? { kind: 'PYQ', paper: doc.paper, file: doc.file } : { kind: 'ARTICLE', sourceName: doc.source.name, file: doc.file };
}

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
      const examination = await tx.examination.findUnique({ where: { code: doc.paper.examCode } });
      if (!examination) throw new ImportError(`Unknown examination "${doc.paper.examCode}" in paper.examCode`);
      const hashes = doc.items.map((item) => contentHash((item.questionEn?.trim() || item.questionHi) as string));
      const existing = await tx.pYQQuestion.findMany({ where: { contentHash: { in: hashes } }, select: { id: true, contentHash: true }, orderBy: { id: 'asc' } });
      const byHash = new Map<string, string>();
      for (const row of existing) if (row.contentHash && !byHash.has(row.contentHash)) byHash.set(row.contentHash, row.id);
      hashes.forEach((hash, index) => { duplicates[index] = byHash.get(hash) ?? null; });
    }
    const batch = await tx.importBatch.create({ data: { kind: doc.kind, formatVersion: doc.formatVersion, fileName: doc.file?.name, fileSha256: doc.file?.sha256, toolVersion: doc.toolVersion, createdById: userId, itemCount: doc.items.length } });
    await tx.importItem.createMany({
      data: doc.items.map((item, position) => ({ batchId: batch.id, position, payload: { ...item, [CONTEXT_KEY]: contextFor(doc) } as Prisma.InputJsonValue, duplicateOfQuestionId: duplicates[position] })),
    });
    return { batch, flaggedDuplicates: duplicates.filter(Boolean).length };
  });
}
