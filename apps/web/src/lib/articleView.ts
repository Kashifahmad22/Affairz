import { formatLabels, labelFor, typeLabels } from './patternLabels';
import type { Detail, Mapping } from '../components/article/types';

/** A past question linked to an article, either by an editor or because the saved tags match. */
export type Connected = { id: string; paper: { year: number; paperName: string }; text: string; reason: string; format?: string; note?: string; mapped: boolean };
export type Similar = { reason: string; question: { id: string; questionEn: string; format?: string; paper: { year: number; paperName: string } } };

export const MAPPED_REASON = 'Mapped by an editor';

/** One list: editor-mapped questions first, then tag matches, each question once. */
export function mergeConnected(mappings: Mapping[], similar: Similar[]): Connected[] {
  const seen = new Set<string>();
  const out: Connected[] = [];
  for (const { pyqQuestion: q, relevanceNote } of mappings) {
    if (seen.has(q.id)) continue;
    seen.add(q.id);
    out.push({ id: q.id, paper: q.paper, text: q.questionEn, reason: MAPPED_REASON, note: relevanceNote || undefined, mapped: true });
  }
  for (const { reason, question: q } of similar) {
    if (seen.has(q.id)) continue;
    seen.add(q.id);
    out.push({ id: q.id, paper: q.paper, text: q.questionEn, reason, format: q.format, mapped: false });
  }
  return out;
}

export type WhyRow = { label: string; values: string[] };

/** What the saved tags say about why this article matters. A row with nothing to show is left out; nothing is written from nowhere. */
export function whyRows(item: Detail, connectedCount: number): WhyRow[] {
  const rows: WhyRow[] = [
    { label: 'Subjects', values: (item.subjects ?? []).map((row) => row.subject.nameEn) },
    { label: 'Topics', values: (item.topics ?? []).map((row) => row.topic.nameEn) },
    { label: 'Kind of news', values: item.caType ? [labelFor(typeLabels, item.caType)] : [] },
    { label: 'Likely question styles', values: (item.likelyFormats ?? []).filter((format) => format !== 'DESCRIPTIVE').map((format) => labelFor(formatLabels, format)) },
    { label: 'Exams', values: (item.examinations ?? []).map((row) => row.examination.code) },
    { label: 'Past questions', values: connectedCount ? [`${connectedCount} connected ${connectedCount === 1 ? 'question' : 'questions'}`] : [] },
  ];
  return rows.filter((row) => row.values.length > 0);
}

export type SectionId = 'read' | 'facts' | 'pyqs' | 'practice';
export const sectionDomId = (id: SectionId) => `article-${id}`;

/** The sections that exist for this article, in page order. */
export function presentSections(has: { facts: boolean; pyqs: boolean; practice: boolean }): { id: SectionId; label: string }[] {
  return [
    { id: 'read' as const, label: 'Read' },
    ...(has.facts ? [{ id: 'facts' as const, label: 'Facts' }] : []),
    ...(has.pyqs ? [{ id: 'pyqs' as const, label: 'PYQs' }] : []),
    ...(has.practice ? [{ id: 'practice' as const, label: 'Practice' }] : []),
  ];
}
