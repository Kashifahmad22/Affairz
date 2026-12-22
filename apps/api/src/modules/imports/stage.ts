import type { ImportBatch, Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { recordAudit } from '../audit/record';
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
    let editionSourceId: string | undefined;
    if (doc.kind === 'ARTICLE' && doc.edition) {
      const source = await tx.source.findFirstOrThrow({ where: { name: { equals: doc.source.name, mode: 'insensitive' } } });
      editionSourceId = source.id;
    }
    const batch = await tx.importBatch.create({ data: { kind: doc.kind, formatVersion: doc.formatVersion, fileName: doc.file?.name, fileSha256: doc.file?.sha256, toolVersion: doc.toolVersion, createdById: userId, itemCount: doc.items.length } });
    await tx.importItem.createMany({
      data: doc.items.map((item, position) => ({ batchId: batch.id, position, payload: { ...item, [CONTEXT_KEY]: contextFor(doc) } as Prisma.InputJsonValue, duplicateOfQuestionId: duplicates[position] })),
    });
    if (doc.kind === 'ARTICLE' && doc.edition && editionSourceId) {
      const { date, editionLabel, ...rest } = doc.edition;
      // One edition per paper per day: a re-import replaces the brief, and it goes back to draft until the new batch is published.
      const data = { editionLabel: editionLabel ?? null, brief: { date, ...(editionLabel ? { editionLabel } : {}), ...rest } as Prisma.InputJsonValue, aiDrafted: true, publicationStatus: 'DRAFT' as const, importBatchId: batch.id };
      await tx.dailyEdition.upsert({ where: { sourceId_editionDate: { sourceId: editionSourceId, editionDate: new Date(`${date}T00:00:00Z`) } }, create: { sourceId: editionSourceId, editionDate: new Date(`${date}T00:00:00Z`), ...data }, update: data });
    }
    const flaggedDuplicates = duplicates.filter(Boolean).length;
    await recordAudit(tx, { actorId: userId, action: 'import.stage', entityType: 'import-batch', entityId: batch.id, metadata: { kind: doc.kind, items: doc.items.length, flaggedDuplicates } });
    return { batch, flaggedDuplicates };
  });
}
