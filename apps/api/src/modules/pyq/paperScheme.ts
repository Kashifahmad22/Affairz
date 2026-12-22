import { Prisma } from '@prisma/client';
import { z } from 'zod';

/**
 * Optional paper-level marking scheme on the admin PYQ create/update body.
 * Leave all three out when the scheme is unknown: students then get 1 point per right answer and no penalty.
 * `changeScheme` must be true to replace a scheme the paper already has (official papers carry one from import).
 */
export const schemeFields = {
  marksPerQuestion: z.coerce.number().positive('Marks per question must be greater than 0').max(100).optional().nullable(),
  negativeMarks: z.coerce.number().min(0, 'Negative marks cannot be below 0').max(100).optional().nullable(),
  markingNote: z.string().max(500).optional().nullable(),
  changeScheme: z.boolean().optional(),
};

type SchemeInput = { marksPerQuestion?: number | null; negativeMarks?: number | null; markingNote?: string | null; changeScheme?: boolean };
const fail = (statusCode: number, message: string) => Object.assign(new Error(message), { statusCode });

/** Cross-field rules: a penalty needs marks, and cannot exceed the marks for a right answer. Returns an error message or null. */
export function schemeProblem(input: SchemeInput): string | null {
  const { marksPerQuestion, negativeMarks } = input;
  if (negativeMarks != null && marksPerQuestion == null) return 'Enter marks per question when you set negative marks';
  if (marksPerQuestion != null && negativeMarks != null && negativeMarks > marksPerQuestion) return 'Negative marks cannot be more than marks per question';
  return null;
}

/**
 * Finds or creates the paper for a question and applies the marking scheme the admin supplied.
 * - New paper: the supplied scheme is stored (or none).
 * - Existing paper with a scheme: kept untouched unless the same scheme is sent again; a different scheme needs
 *   `changeScheme: true`, otherwise 409. This protects official papers (imported with their own scheme).
 * - Existing paper without a scheme: the supplied scheme is stored.
 */
export async function upsertPaper(tx: Prisma.TransactionClient, input: { examinationId: string; year: number; paperName: string; sourceDocument?: string | null } & SchemeInput) {
  const problem = schemeProblem(input);
  if (problem) throw fail(400, problem);
  const supplied = input.marksPerQuestion != null;
  const where = { examinationId_year_paperName: { examinationId: input.examinationId, year: input.year, paperName: input.paperName } };
  const existing = await tx.pYQPaper.findUnique({ where });
  const scheme = supplied ? { marksPerQuestion: input.marksPerQuestion!, negativeMarks: input.negativeMarks ?? 0, markingNote: input.markingNote ?? null } : null;
  if (!existing) return tx.pYQPaper.create({ data: { examinationId: input.examinationId, year: input.year, paperName: input.paperName, sourceDocument: input.sourceDocument, ...(scheme ?? {}) } });
  const hasScheme = existing.marksPerQuestion != null;
  const apart = (a: number, b: number) => Math.abs(a - b) > 1e-6; // official schemes are stored as floats such as 200/150
  const differs = scheme && (apart(existing.marksPerQuestion ?? 0, scheme.marksPerQuestion) || apart(existing.negativeMarks ?? 0, scheme.negativeMarks));
  if (hasScheme && differs && !input.changeScheme) throw fail(409, 'This paper already has a marking scheme. Choose "Change scheme" to replace it.');
  return tx.pYQPaper.update({ where: { id: existing.id }, data: { sourceDocument: input.sourceDocument, ...(scheme && (!hasScheme || input.changeScheme) ? scheme : {}) } });
}
