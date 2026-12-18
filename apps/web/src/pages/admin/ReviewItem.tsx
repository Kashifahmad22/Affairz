import * as React from 'react';
import { useMutation } from '@tanstack/react-query';
import { ApiError, apiRequest } from '../../lib/api';

export type Subject = { id: string; nameEn: string; topics: { id: string; nameEn: string }[] };
export type SubjectSuggestion = { subjectId: string; subjectName: string; confident: boolean };
export type Examination = { id: string; code: string; name: string };
export type ImportItemRow = { id: string; position: number; payload: Record<string, any>; status: 'PENDING' | 'APPROVED' | 'REJECTED'; duplicateOfQuestionId?: string | null; reviewNote?: string | null; createdRecordId?: string | null };
type Draft = Record<string, any>;
const formats = ['SINGLE_CORRECT', 'MULTIPLE_STATEMENTS', 'ASSERTION_REASON', 'MATCH_FOLLOWING', 'CHRONOLOGY', 'DESCRIPTIVE'];
const kinds = ['EDITORIAL', 'NEWS', 'EXPLAINER'];
const input = 'w-full min-h-[40px] rounded-lg border border-edge p-2 text-sm';
const num = (value: unknown) => (value === '' || value === undefined || value === null ? undefined : Number(value));
const str = (value: unknown) => (typeof value === 'string' && value.trim() ? value : undefined);
const lines = (value: unknown) => (Array.isArray(value) ? value.join('\n') : '');
const toLines = (value: string) => { const list = value.split('\n').map((line) => line.trim()).filter(Boolean); return list.length ? list : undefined; };

/** Builds the API payload from the edited draft. `_context` and the provenance fields (pageNumber, extractionMethod, extractionConfidence, aiDrafted, retrievedAt) are never sent: the server owns them. */
export function buildPayload(kind: 'PYQ' | 'ARTICLE', d: Draft): Draft {
  if (kind === 'ARTICLE') return { headlineEn: d.headlineEn, headlineHi: str(d.headlineHi), summaryEn: d.summaryEn, summaryHi: str(d.summaryHi), contentEn: d.contentEn, contentHi: str(d.contentHi), importantFacts: toLines(d.importantFactsText ?? ''), contentKind: d.contentKind, originalUrl: d.originalUrl, publishedAt: d.publishedAt, sourceText: str(d.sourceText), suggestedSubjects: d.suggestedSubjects, suggestedTopics: d.suggestedTopics };
  const structured = String(d.structuredText ?? '').trim();
  return { questionNumber: num(d.questionNumber), questionEn: str(d.questionEn), questionHi: str(d.questionHi), format: d.format, options: (d.options ?? []).map((o: Draft) => ({ label: o.label, textEn: str(o.textEn), textHi: str(o.textHi) })), answerLabel: str(d.answerLabel), marks: num(d.marks), wordLimit: num(d.wordLimit), structuredData: structured ? JSON.parse(structured) : undefined };
}

function initialDraft(payload: Draft): Draft {
  const { _context, ...rest } = payload;
  return { ...rest, options: rest.options ?? [], structuredText: rest.structuredData === undefined ? '' : JSON.stringify(rest.structuredData, null, 2), importantFactsText: lines(rest.importantFacts) };
}

export function ReviewItem({ item, subjects, exams, suggestion, onChanged }: { item: ImportItemRow; subjects: Subject[]; exams: Examination[]; suggestion?: SubjectSuggestion; onChanged: () => void }) {
  const context = item.payload._context as { kind: 'PYQ' | 'ARTICLE'; paper?: Record<string, any>; file?: { name: string }; sourceName?: string } | undefined;
  const kind = context?.kind ?? (item.payload.headlineEn !== undefined ? 'ARTICLE' : 'PYQ');
  const [draft, setDraft] = React.useState<Draft>(() => initialDraft(item.payload));
  const [subjectIds, setSubjectIds] = React.useState<string[]>(() => (suggestion ? [suggestion.subjectId] : [])); const [topicIds, setTopicIds] = React.useState<string[]>([]); const [examinationIds, setExaminationIds] = React.useState<string[]>([]);
  const [error, setError] = React.useState(''); const [rejecting, setRejecting] = React.useState(false); const [note, setNote] = React.useState('');
  const pending = item.status === 'PENDING'; const set = (key: string, value: unknown) => setDraft((current) => ({ ...current, [key]: value }));
  const text = (key: string, label: string, area = false) => <label className="block text-xs text-slate-600">{label}{area ? <textarea aria-label={label} disabled={!pending} rows={3} value={draft[key] ?? ''} onChange={(e) => set(key, e.target.value)} className={input} /> : <input aria-label={label} disabled={!pending} value={draft[key] ?? ''} onChange={(e) => set(key, e.target.value)} className={input} />}</label>;
  const subjectId = subjectIds[0] ?? ''; const topics = subjects.find((s) => s.id === subjectId)?.topics ?? [];
  const approve = useMutation({
    mutationFn: () => {
      let payload: Draft; try { payload = buildPayload(kind, draft); } catch { throw new Error('Structured data is not valid JSON'); }
      const body = kind === 'PYQ' ? { payload, subjectId: subjectId || undefined, topicId: topicIds[0] || undefined } : { payload, subjectIds, topicIds, examinationIds };
      return apiRequest(`/admin/imports/items/${item.id}/approve`, { method: 'POST', body: JSON.stringify(body) });
    },
    onSuccess: () => { setError(''); onChanged(); }, onError: (e) => { setError(e.message); if (e instanceof ApiError && e.status === 409) onChanged(); },
  });
  const reject = useMutation({ mutationFn: () => apiRequest(`/admin/imports/items/${item.id}/reject`, { method: 'POST', body: JSON.stringify({ note }) }), onSuccess: () => { setError(''); setRejecting(false); onChanged(); }, onError: (e) => { setError(e.message); if (e instanceof ApiError && e.status === 409) onChanged(); } });
  const picks = (label: string, options: { id: string; name: string }[], value: string[], setValue: (v: string[]) => void) => <label className="block text-xs text-slate-600">{label}<select aria-label={label} multiple disabled={!pending} value={value} onChange={(e) => setValue(Array.from(e.target.selectedOptions, (o) => o.value))} className={`${input} h-24`}>{options.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select></label>;
  const conf = kind === 'PYQ' && typeof item.payload.extractionConfidence === 'number' ? `${Math.round(item.payload.extractionConfidence * 100)}%` : undefined;
  const article = kind === 'ARTICLE';
  const ai = item.payload.extractionMethod === 'AI' || item.payload.aiDrafted === true;
  const badge = item.status === 'APPROVED' ? 'bg-pen/20 text-pen' : item.status === 'REJECTED' ? 'bg-red-100 text-red-700' : 'bg-slate-100 text-slate-600';

  return <div data-testid="import-item" className="space-y-3 card p-5">
    <div className="flex flex-wrap items-center gap-2 text-sm"><strong>Item {item.position + 1}</strong><span className={`rounded-full px-2 py-0.5 text-xs ${badge}`}>{item.status === 'APPROVED' ? 'Approved' : item.status === 'REJECTED' ? 'Rejected' : 'Pending'}</span>{ai && <span className="rounded-full bg-violet-100 px-2 py-0.5 text-xs text-violet-700">AI</span>}{item.duplicateOfQuestionId && <a href={`/pyqs/${item.duplicateOfQuestionId}`} target="_blank" rel="noreferrer" title="Opens the public page if the question is published" className="rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-800 underline">Possible duplicate</a>}</div>
    <p className="text-xs text-slate-600">{[article && item.payload.retrievedAt && `retrieved ${item.payload.retrievedAt}`, context?.file?.name && `File ${context.file.name}`, kind === 'PYQ' && item.payload.pageNumber && `page ${item.payload.pageNumber}`, kind === 'PYQ' && `method ${item.payload.extractionMethod}`, conf && `confidence ${conf}`, context?.paper && `${context.paper.examCode} ${context.paper.year} ${context.paper.stage} ${context.paper.paperCode}`, kind === 'PYQ' && context?.paper && `answer key ${context.paper.answerKeyKind}`, context?.sourceName && `source ${context.sourceName}`].filter(Boolean).join(' · ')}</p>
    {kind === 'PYQ' ? <div className="grid gap-2 md:grid-cols-2">
      {text('questionNumber', 'Question number')}
      {text('questionEn', 'Question English', true)}{text('questionHi', 'Question Hindi', true)}
      <label className="block text-xs text-slate-600">Format<select aria-label="Format" disabled={!pending} value={draft.format} onChange={(e) => set('format', e.target.value)} className={input}>{formats.map((f) => <option key={f}>{f}</option>)}</select></label>
      {text('answerLabel', 'Answer label')}{text('marks', 'Marks')}{text('wordLimit', 'Word limit')}
      <div className="space-y-1 md:col-span-2"><p className="text-xs text-slate-600">Options <span className="sr-only">(each row: label, English text, Hindi text)</span></p><div aria-hidden="true" className="grid grid-cols-[4rem_1fr_1fr] gap-2 text-xs text-slate-600"><span>Label</span><span>English</span><span>Hindi</span></div>{(draft.options as Draft[]).map((option, index) => { const upd = (key: string, value: string) => set('options', draft.options.map((o: Draft, i: number) => (i === index ? { ...o, [key]: value } : o))); return <div className="grid grid-cols-[4rem_1fr_1fr] gap-2" key={index}><input aria-label={`Option ${index + 1} label`} disabled={!pending} value={option.label ?? ''} onChange={(e) => upd('label', e.target.value)} className={input} /><input aria-label={`Option ${index + 1} English`} disabled={!pending} value={option.textEn ?? ''} onChange={(e) => upd('textEn', e.target.value)} className={input} /><input aria-label={`Option ${index + 1} Hindi`} disabled={!pending} value={option.textHi ?? ''} onChange={(e) => upd('textHi', e.target.value)} className={input} /></div>; })}</div>
      <div className="md:col-span-2">{text('structuredText', 'Structured data (JSON)', true)}</div>
      {pending && <><label className="block text-xs text-slate-600">Subject (required){suggestion && kind === 'PYQ' && <span className="ml-2 rounded-full bg-mark/25 px-2 py-0.5 text-pen">Suggested: {suggestion.subjectName} · {suggestion.confident ? 'confident' : 'low confidence, please check'}</span>}<select aria-label="Subject" value={subjectId} onChange={(e) => { setSubjectIds(e.target.value ? [e.target.value] : []); setTopicIds([]); }} className={input}><option value="">Select subject</option>{subjects.map((s) => <option key={s.id} value={s.id}>{s.nameEn}</option>)}</select></label><label className="block text-xs text-slate-600">Topic<select aria-label="Topic" value={topicIds[0] ?? ''} onChange={(e) => setTopicIds(e.target.value ? [e.target.value] : [])} className={input}><option value="">No topic</option>{topics.map((t) => <option key={t.id} value={t.id}>{t.nameEn}</option>)}</select></label></>}
    </div> : <div className="grid gap-2 md:grid-cols-2">
      {text('headlineEn', 'Headline English')}{text('headlineHi', 'Headline Hindi')}{text('summaryEn', 'Summary English', true)}{text('summaryHi', 'Summary Hindi', true)}{text('contentEn', 'Content English', true)}{text('contentHi', 'Content Hindi', true)}
      {text('importantFactsText', 'Important facts (one per line)', true)}{text('sourceText', 'Source text', true)}{text('originalUrl', 'Original URL')}{text('publishedAt', 'Published at')}
      <label className="block text-xs text-slate-600">Content kind<select aria-label="Content kind" disabled={!pending} value={draft.contentKind} onChange={(e) => set('contentKind', e.target.value)} className={input}>{kinds.map((k) => <option key={k}>{k}</option>)}</select></label>
      {(draft.suggestedSubjects?.length || draft.suggestedTopics?.length) ? <p className="text-xs text-slate-600 md:col-span-2">Suggested: {[...(draft.suggestedSubjects ?? []), ...(draft.suggestedTopics ?? [])].join(', ')}</p> : null}
      {Array.isArray(item.payload.practiceQuestions) && item.payload.practiceQuestions.length > 0 && <div className="space-y-3 rounded-xl bg-slate-50 p-3 md:col-span-2"><p className="text-xs font-semibold font-medium text-slate-600">AI-drafted practice questions (read them before approving; approving saves them with the article)</p>{(item.payload.practiceQuestions as { format: string; questionEn: string; options: { label: string; textEn: string }[]; correctLabel: string; explanationEn: string }[]).map((question, index) => <div key={index} className="space-y-1 text-sm"><p className="text-xs text-slate-600">{question.format}</p><p className="whitespace-pre-wrap font-medium">{question.questionEn}</p><ul>{question.options.map((option) => <li key={option.label} className={option.label === question.correctLabel ? 'font-semibold text-green-800' : ''}>{option.label}. {option.textEn}{option.label === question.correctLabel ? '  ✓ correct' : ''}</li>)}</ul><p className="text-slate-600">Why: {question.explanationEn}</p></div>)}</div>}
      {pending && <>{picks('Subjects', subjects.map((s) => ({ id: s.id, name: s.nameEn })), subjectIds, setSubjectIds)}{picks('Topics', subjects.flatMap((s) => s.topics).map((t) => ({ id: t.id, name: t.nameEn })), topicIds, setTopicIds)}{picks('Examinations', exams.map((e) => ({ id: e.id, name: e.code })), examinationIds, setExaminationIds)}</>}
    </div>}
    {item.status === 'REJECTED' && item.reviewNote && <p className="text-sm text-slate-600">Reason: {item.reviewNote}</p>}
    {error && <p role="alert" className="rounded-lg bg-red-50 p-2 text-sm text-red-700">{error}</p>}
    {pending && <div className="flex flex-wrap items-center gap-2"><button disabled={approve.isPending} onClick={() => approve.mutate()} className="min-h-[40px] rounded-full bg-ink px-4 text-sm text-on-ink disabled:opacity-50">Approve</button>{rejecting ? <><input aria-label="Rejection reason" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Reason for rejecting" className="min-h-[40px] rounded-lg border border-edge p-2 text-sm" /><button type="button" disabled={!note.trim() || reject.isPending} onClick={() => reject.mutate()} className="min-h-[40px] rounded-full border border-edge px-4 text-sm disabled:opacity-50">Confirm reject</button><button type="button" onClick={() => setRejecting(false)} className="min-h-[40px] px-3 text-sm underline">Cancel</button></> : <button type="button" onClick={() => setRejecting(true)} className="min-h-[40px] rounded-full border border-edge px-4 text-sm">Reject</button>}</div>}
  </div>;
}
