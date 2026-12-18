import { z } from 'zod';
import { hasIndicScript, questionMixesLanguages } from '../../lib/language';
import { incompleteQuestionReason } from '../../lib/questionShape';
import { httpUrl } from '../../lib/httpUrl';
import { zodToJsonSchema } from 'zod-to-json-schema';
import { editionBriefSchema } from '../editions/brief';

const hex64 = z.string().regex(/^[a-f0-9]{64}$/);
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD').refine((value) => {
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}, 'Not a real calendar date');
const isoDateTime = z.string().datetime({ offset: true });
const questionFormat = z.enum(['SINGLE_CORRECT', 'MULTIPLE_STATEMENTS', 'ASSERTION_REASON', 'MATCH_FOLLOWING', 'CHRONOLOGY', 'DESCRIPTIVE']);
const extractionMethod = z.enum(['MANUAL', 'PDF_TEXT', 'OCR', 'AI']);
const contentKind = z.enum(['EDITORIAL', 'NEWS', 'EXPLAINER']);
const caType = z.enum(['SCHEME_OR_POLICY', 'LAW_OR_BODY', 'AWARD_OR_HONOUR', 'SPORTS', 'SUMMIT_OR_INTERNATIONAL', 'REPORT_OR_INDEX', 'PLACE_OR_PERSON_IN_NEWS', 'SCIENCE_TECH_OR_SPACE', 'DEFENCE_OR_EXERCISE', 'ECONOMY_DATA_OR_INSTITUTION', 'ENVIRONMENT_OR_WILDLIFE', 'UP_SPECIFIC', 'OTHER']);
const likelyFormat = z.enum(['SINGLE_CORRECT', 'MULTIPLE_STATEMENTS', 'ASSERTION_REASON', 'MATCH_FOLLOWING', 'CHRONOLOGY']);

export const pyqItemSchema = z.object({
  questionNumber: z.number().int().positive(),
  pageNumber: z.number().int().positive().optional(),
  questionEn: z.string().optional(),
  questionHi: z.string().optional(),
  format: questionFormat,
  options: z.array(z.object({ label: z.string().min(1).max(3), textEn: z.string().optional(), textHi: z.string().optional() })).default([]),
  answerLabel: z.string().optional(),
  structuredData: z.unknown().optional(),
  marks: z.number().int().positive().optional(),
  wordLimit: z.number().int().positive().optional(),
  extractionMethod,
  extractionConfidence: z.number().min(0).max(1).optional(),
}).superRefine((item, ctx) => {
  if (!item.questionEn?.trim() && !item.questionHi?.trim()) ctx.addIssue({ code: 'custom', path: ['questionEn'], message: 'questionEn or questionHi is required' });
  if (item.format === 'DESCRIPTIVE') {
    if (item.options.length) ctx.addIssue({ code: 'custom', path: ['options'], message: 'Descriptive questions cannot have options' });
    if (item.answerLabel) ctx.addIssue({ code: 'custom', path: ['answerLabel'], message: 'Descriptive questions cannot have an answer label' });
    return;
  }
  if (item.options.length < 2 || item.options.length > 6) ctx.addIssue({ code: 'custom', path: ['options'], message: 'Expected 2 to 6 options' });
  const labels = item.options.map((option) => option.label);
  if (new Set(labels).size !== labels.length) ctx.addIssue({ code: 'custom', path: ['options'], message: 'Option labels must be unique' });
  if (item.answerLabel && !labels.includes(item.answerLabel)) ctx.addIssue({ code: 'custom', path: ['answerLabel'], message: 'answerLabel must be one of the option labels' });
});

/** An AI-drafted practice question for one article: not a PYQ, and always reviewed by a person before students see it. */
export const practiceQuestionSchema = z.object({
  format: likelyFormat,
  questionEn: z.string().min(1).max(2000),
  options: z.array(z.object({ label: z.string().min(1).max(3), textEn: z.string().min(1).max(600) })).min(2).max(5),
  correctLabel: z.string().min(1).max(3),
  explanationEn: z.string().min(1).max(1500),
}).refine((q) => q.options.some((option) => option.label === q.correctLabel), { message: 'correctLabel must match an option label' })
  .refine((q) => new Set(q.options.map((option) => option.label)).size === q.options.length, { message: 'option labels must be unique' })
  .refine((q) => !questionMixesLanguages({ questionEn: q.questionEn, explanationEn: q.explanationEn, options: q.options }), { message: 'English question fields must not contain Hindi or other Indian-script text' })
  .refine((q) => !incompleteQuestionReason(q), (q) => ({ message: `${incompleteQuestionReason(q)}: write the items into the question text` }));

export const articleItemSchema = z.object({
  headlineEn: z.string().min(1).max(300).refine((text) => !hasIndicScript(text), { message: 'English text must not contain Hindi script' }),
  headlineHi: z.string().optional(),
  summaryEn: z.string().min(1).refine((text) => !hasIndicScript(text), { message: 'English text must not contain Hindi script' }),
  summaryHi: z.string().optional(),
  contentEn: z.string().min(1).refine((text) => !hasIndicScript(text), { message: 'English text must not contain Hindi script' }),
  contentHi: z.string().optional(),
  importantFacts: z.array(z.string()).optional(),
  contentKind,
  originalUrl: httpUrl,
  publishedAt: isoDateTime,
  retrievedAt: isoDateTime,
  sourceText: z.string().optional(),
  suggestedSubjects: z.array(z.string()).optional(),
  suggestedTopics: z.array(z.string()).optional(),
  caType: caType.optional(),
  likelyFormats: z.array(likelyFormat).max(3).optional(),
  practiceQuestions: z.array(practiceQuestionSchema).max(6).optional(),
  aiDrafted: z.boolean(),
});

const common = {
  formatVersion: z.literal(1),
  toolVersion: z.string().optional(),
  file: z.object({ name: z.string().min(1), sha256: hex64 }).optional(),
};

export const pyqDocumentSchema = z.object({
  ...common,
  kind: z.literal('PYQ'),
  paper: z.object({
    examCode: z.string().min(1).default('UPPCS'),
    year: z.number().int().min(1990).max(2100),
    stage: z.enum(['PRELIMS', 'MAINS']),
    paperCode: z.string().min(1),
    heldOn: isoDate,
    bookletSeries: z.string().optional(),
    officialUrl: httpUrl.optional(),
    answerKeyKind: z.enum(['PROVISIONAL', 'FINAL', 'UNOFFICIAL', 'NONE']),
    answerKeySha256: hex64.optional(),
  }),
  items: z.array(pyqItemSchema).min(1).max(500),
});

export const articleDocumentSchema = z.object({
  ...common,
  kind: z.literal('ARTICLE'),
  source: z.object({ name: z.string().min(1) }),
  /** Optional daily-edition extras (snapshot, exam traps, Mains practice, quick recall) for one paper on one day. */
  edition: editionBriefSchema.optional(),
  items: z.array(articleItemSchema).min(1).max(200),
});

/** Mains papers are descriptive only; Prelims papers are objective only (a refinement, so it is enforced by the API, not in the JSON Schema). */
export const STAGE_FORMAT_MESSAGES = { MAINS: 'Mains questions must be DESCRIPTIVE', PRELIMS: 'Prelims questions cannot be DESCRIPTIVE' } as const;
export function stageFormatError(stage: 'PRELIMS' | 'MAINS', format: string): string | null {
  if (stage === 'MAINS' && format !== 'DESCRIPTIVE') return STAGE_FORMAT_MESSAGES.MAINS;
  if (stage === 'PRELIMS' && format === 'DESCRIPTIVE') return STAGE_FORMAT_MESSAGES.PRELIMS;
  return null;
}

export const importDocumentSchema = z.discriminatedUnion('kind', [pyqDocumentSchema, articleDocumentSchema]).superRefine((doc, ctx) => {
  if (doc.kind === 'ARTICLE' && doc.edition) {
    const headlines = new Set(doc.items.map((item) => item.headlineEn.trim().toLowerCase()));
    doc.items.forEach((item, index) => {
      if (item.publishedAt.slice(0, 10) !== doc.edition!.date) ctx.addIssue({ code: 'custom', path: ['items', index, 'publishedAt'], message: `publishedAt must fall on the edition date ${doc.edition!.date}` });
    });
    const linked: [string, string | undefined][] = [
      ...doc.edition.snapshot.map((entry, i): [string, string | undefined] => [`edition.snapshot.${i}.headline`, entry.headline]),
      ...doc.edition.staticLinks.map((entry, i): [string, string | undefined] => [`edition.staticLinks.${i}.headline`, entry.headline]),
    ];
    for (const [path, headline] of linked) if (headline && !headlines.has(headline.trim().toLowerCase())) ctx.addIssue({ code: 'custom', path: path.split('.'), message: 'headline must match the headlineEn of an article in this document' });
    if (doc.edition.recall.matchPairs.length && doc.edition.recall.matchPairs.length < 3) ctx.addIssue({ code: 'custom', path: ['edition', 'recall', 'matchPairs'], message: 'A match puzzle needs at least 3 pairs' });
  }
  if (doc.kind !== 'PYQ') return;
  doc.items.forEach((item, index) => {
    const message = stageFormatError(doc.paper.stage, item.format);
    if (message) ctx.addIssue({ code: 'custom', path: ['items', index, 'format'], message });
  });
});

export type ImportDocument = z.infer<typeof importDocumentSchema>;
export type PyqItem = z.infer<typeof pyqItemSchema>;
export type ArticleItem = z.infer<typeof articleItemSchema>;

/** JSON Schema for Python and other tools; committed as docs/import-format-v1.schema.json. */
export function importJsonSchema(): unknown {
  return JSON.parse(JSON.stringify((zodToJsonSchema as (schema: unknown, options: unknown) => unknown)(importDocumentSchema, { name: 'ImportDocumentV1', $refStrategy: 'none' })));
}
