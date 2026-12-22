import type { Prisma } from '@prisma/client';
import { practicePyqSelect, publishedPyqWhere } from './publicProjections';
import { primarySubject } from './subjectAttribution';

/**
 * The one place that decides which fields of a practice question a student receives. Both the practice session route and any later route
 * that lists questions for revision build their output here, so they cannot expose different fields. Nothing in this view reveals an answer:
 * no correct option, no explanation, no source text, no reviewer or workflow data.
 */
export type CaOption = { label: string; textEn: string };

/** What to read for a current-affairs practice question. Never includes `correctLabel`, `explanationEn` or `aiDrafted`. */
export const caPracticeSelect = { id: true, format: true, questionEn: true, options: true, currentAffair: { select: { id: true, headlineEn: true, publishedAt: true, subjects: { select: { subject: { select: { id: true, nameEn: true } } } } } } } as const satisfies Prisma.NewsPracticeQuestionSelect;

/** Which past questions are practisable by students: published, objective, Prelims. Shared by the practice routes. */
export const practiceWhere = { ...publishedPyqWhere, format: { not: 'DESCRIPTIVE' }, paper: { stage: 'PRELIMS' } } as const;

export type PyqPracticeRow = Prisma.PYQQuestionGetPayload<{ select: typeof practicePyqSelect }>;
export type CaPracticeRow = Prisma.NewsPracticeQuestionGetPayload<{ select: typeof caPracticeSelect }>;

export const pyqPracticeView = (q: PyqPracticeRow) => ({ kind: 'PYQ' as const, id: q.id, format: q.format, questionEn: q.questionEn, options: q.options.map((o) => ({ id: o.id, label: o.label, textEn: o.textEn })), subject: q.subject?.nameEn ?? null, paper: { year: q.paper.year, paperName: q.paper.paperName, answerKeyKind: q.paper.answerKeyKind } });

export const caPracticeView = (q: CaPracticeRow) => ({ kind: 'CA' as const, id: q.id, format: q.format, questionEn: q.questionEn, options: (q.options as CaOption[]).map((o) => ({ id: o.label, label: o.label, textEn: o.textEn })), subject: primarySubject(q.currentAffair.subjects)?.nameEn ?? null, article: { id: q.currentAffair.id, headlineEn: q.currentAffair.headlineEn, publishedAt: q.currentAffair.publishedAt }, paper: { answerKeyKind: 'AI_DRAFTED' } });
