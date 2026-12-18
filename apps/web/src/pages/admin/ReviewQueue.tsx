import * as React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, apiRequest } from '../../lib/api';
import { formatIssues } from '../../lib/formatIssues';

const maxBytes = 10 * 1024 * 1024;
import { ReviewItem, type Examination, type ImportItemRow, type Subject, type SubjectSuggestion } from './ReviewItem';

type Batch = { id: string; kind: string; fileName?: string | null; createdBy?: { name?: string | null; email?: string | null } | null; createdByName?: string | null; uploadedBy?: string | null; itemCount: number; createdAt: string; counts: { PENDING: number; APPROVED: number; REJECTED: number } };

/** A name a person can recognise for a batch. Only uses what the API returned: the file name, else who imported it and when, else the id prefix. */
export function batchTitle(batch: Pick<Batch, 'id' | 'fileName' | 'createdAt' | 'createdBy' | 'createdByName' | 'uploadedBy'>): string {
  const file = batch.fileName?.trim();
  if (file) return file;
  const who = (batch.createdByName ?? batch.createdBy?.name ?? batch.createdBy?.email ?? batch.uploadedBy ?? '').trim();
  const when = new Date(batch.createdAt);
  if (who && !Number.isNaN(when.getTime())) return `Import by ${who} on ${when.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}`;
  return `Untitled import (${batch.id.slice(0, 8)})`;
}

export function ReviewQueue({ onMessage }: { onMessage: (message: string) => void }) {
  const client = useQueryClient(); const [batchId, setBatchId] = React.useState<string>(); const [status, setStatus] = React.useState(''); const [uploadError, setUploadError] = React.useState<string[]>([]);
  const batches = useQuery({ queryKey: ['import-batches'], queryFn: () => apiRequest<Batch[]>('/admin/imports') });
  const items = useQuery({ queryKey: ['import-items', batchId, status], enabled: Boolean(batchId), queryFn: () => apiRequest<ImportItemRow[]>(`/admin/imports/${batchId}/items${status ? `?status=${status}` : ''}`) });
  const suggestions = useQuery({ queryKey: ['import-suggestions', batchId], enabled: Boolean(batchId), queryFn: () => apiRequest<Record<string, SubjectSuggestion>>(`/admin/imports/${batchId}/suggestions`) });
  const subjects = useQuery({ queryKey: ['catalog-subjects'], queryFn: () => apiRequest<Subject[]>('/catalog/subjects') });
  const exams = useQuery({ queryKey: ['catalog-exams'], queryFn: () => apiRequest<Examination[]>('/catalog/examinations') });
  const refresh = () => { client.invalidateQueries({ queryKey: ['import-batches'] }); client.invalidateQueries({ queryKey: ['import-items'] }); client.invalidateQueries({ queryKey: ['import-suggestions'] }); };
  async function upload(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]; event.target.value = ''; if (!file) return; setUploadError([]);
    if (file.size > maxBytes) { setUploadError([`That file is ${(file.size / 1048576).toFixed(1)} MB; the limit is 10 MB. Split it into smaller imports.`]); return; }
    try {
      const body = JSON.parse(await file.text());
      const result = await apiRequest<{ batch: Batch; flaggedDuplicates: number }>('/admin/imports', { method: 'POST', body: JSON.stringify(body) });
      onMessage(`Import staged: ${result.data.batch.itemCount} items, ${result.data.flaggedDuplicates} possible duplicates.`); setBatchId(result.data.batch.id); refresh();
    } catch (error) { setUploadError(error instanceof SyntaxError ? ['That file is not valid JSON.'] : [(error as Error).message, ...formatIssues(error instanceof ApiError ? error.issues : undefined)]); }
  }
  return <div className="space-y-6">
    <section className="space-y-3 card p-6"><h2 className="text-2xl">Import a document</h2><p className="text-sm text-slate-600">Upload an import JSON (format v1). Nothing goes live until you approve each item; approved items are created as drafts.</p><label className="block text-sm font-semibold" htmlFor="import-file">Import file (JSON)</label><input id="import-file" type="file" accept=".json,application/json" onChange={upload} className="block text-sm" />{uploadError.length > 0 && <div role="alert" className="space-y-1 rounded-lg bg-red-50 p-2 text-sm text-red-700">{uploadError.map((line, i) => <p key={i}>{line}</p>)}</div>}</section>
    <ApplyTags onMessage={onMessage} />
    <section><h2 className="mb-3 text-2xl">Batches</h2><div className="space-y-3">{batches.data?.data.map((batch) => <div className={`flex flex-wrap items-center justify-between gap-3 card p-5 ${batch.id === batchId ? 'ring-2 ring-pen' : ''}`} key={batch.id}><div><h3 className="text-lg">{batch.kind} · {batchTitle(batch)}</h3><p className="text-sm text-slate-600">{new Date(batch.createdAt).toLocaleString()} · {batch.itemCount} items · {batch.counts.PENDING} pending · {batch.counts.APPROVED} approved · {batch.counts.REJECTED} rejected</p></div><div className="flex flex-wrap items-center gap-2">{batch.counts.APPROVED > 0 && <PublishApproved batch={batch} onMessage={onMessage} onDone={refresh} />}{batch.kind === 'PYQ' && batch.counts.PENDING > 0 && <BulkApprove batch={batch} subjects={subjects.data?.data ?? []} onMessage={onMessage} onDone={refresh} />}{batch.kind === 'ARTICLE' && batch.counts.PENDING > 0 && <ArticleBulkApprove batch={batch} subjects={subjects.data?.data ?? []} onMessage={onMessage} onDone={refresh} />}<button onClick={() => setBatchId(batch.id === batchId ? undefined : batch.id)} className="min-h-[40px] rounded-full border border-edge px-4 text-sm">{batch.id === batchId ? 'Hide items' : 'Review items'}</button></div></div>)}{batches.data && !batches.data.data.length && <p className="text-sm text-slate-600">No imports yet.</p>}</div></section>
    {batchId && <section className="space-y-3"><div className="flex items-center justify-between"><h2 className="text-2xl">Items</h2><select aria-label="Item status filter" value={status} onChange={(e) => setStatus(e.target.value)} className="field !w-auto"><option value="">All</option><option value="PENDING">Pending</option><option value="APPROVED">Approved</option><option value="REJECTED">Rejected</option></select></div>{items.data?.data.map((item) => <ReviewItem key={`${item.id}-${suggestions.data?.data[item.id]?.subjectId ?? 'none'}`} item={item} subjects={subjects.data?.data ?? []} exams={exams.data?.data ?? []} suggestion={suggestions.data?.data[item.id]} onChanged={refresh} />)}</section>}
  </div>;
}

type BulkResult = { approved: number; skipped: { itemId: string; questionNumber: number | null; reason: string }[]; pendingLeft: number };

/** Approves every clean pending question of a batch as a draft; flagged, duplicate and unanswered ones stay pending for a person. */
function BulkApprove({ batch, subjects, onMessage, onDone }: { batch: Batch; subjects: Subject[]; onMessage: (message: string) => void; onDone: () => void }) {
  const [subjectId, setSubjectId] = React.useState(''); const [busy, setBusy] = React.useState(false);
  async function runWithTags(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]; event.target.value = ''; if (!file) return;
    if (!window.confirm('Approve all clean pending questions in this batch as drafts, each under the subject in the tag file, and save its tags? Flagged, duplicate, unanswered and untagged ones stay pending. Nothing is published.')) return;
    setBusy(true);
    try {
      const result = await apiRequest<BulkResult & { tagged?: { applied: number } }>(`/admin/imports/${batch.id}/approve-all`, { method: 'POST', body: JSON.stringify({ tags: tagBody(JSON.parse(await file.text()) as TagFile) }) });
      const { approved, skipped, tagged } = result.data;
      onMessage(`Approved ${approved} as drafts with tags${tagged ? ` (${tagged.applied} tagged)` : ''}. ${skipped.length} left pending${skipped.length ? `: ${skipped.slice(0, 8).map((s) => `Q${s.questionNumber ?? '?'} (${s.reason})`).join('; ')}${skipped.length > 8 ? '; …' : ''}` : '.'}`);
      onDone();
    } catch (error) { onMessage(error instanceof SyntaxError || error instanceof TypeError ? 'That is not a tag file made by "affairz pyq tag".' : (error as Error).message); } finally { setBusy(false); }
  }
  async function run(useSuggestions = false) {
    const name = subjects.find((subject) => subject.id === subjectId)?.nameEn ?? 'the chosen subject';
    const where = useSuggestions ? 'under each question\'s own suggested subject (confident suggestions only)' : `under "${name}"`;
    if (!window.confirm(`Approve all clean pending questions in this batch as drafts ${where}? Flagged, duplicate, unanswered and unsure ones stay pending. Nothing is published.`)) return;
    setBusy(true);
    try {
      const result = await apiRequest<BulkResult>(`/admin/imports/${batch.id}/approve-all`, { method: 'POST', body: JSON.stringify(useSuggestions ? { useSuggestions: true } : { subjectId }) });
      const { approved, skipped } = result.data;
      onMessage(`Approved ${approved} as drafts. ${skipped.length} left pending${skipped.length ? `: ${skipped.slice(0, 8).map((s) => `Q${s.questionNumber ?? '?'} (${s.reason})`).join('; ')}${skipped.length > 8 ? '; …' : ''}` : '.'}`);
      onDone();
    } catch (error) { onMessage((error as Error).message); } finally { setBusy(false); }
  }
  return <div className="flex flex-wrap items-center gap-2"><select aria-label={`Subject for bulk approval of ${batchTitle(batch)}`} value={subjectId} onChange={(e) => setSubjectId(e.target.value)} className="field !w-auto"><option value="">Subject…</option>{subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.nameEn}</option>)}</select><button disabled={!subjectId || busy} onClick={() => run()} className="min-h-[40px] rounded-full bg-ink px-4 text-sm text-on-ink disabled:opacity-40">{busy ? 'Approving…' : 'Approve all clean'}</button><button disabled={busy} onClick={() => run(true)} className="min-h-[40px] rounded-full border border-ink px-4 text-sm disabled:opacity-40">Approve confident suggestions</button><label className={`cursor-pointer min-h-[40px] rounded-full border border-ink px-4 text-sm ${busy ? 'opacity-40' : ''}`}>Approve using tag file<input type="file" accept=".json,application/json" aria-label={`Tag file for ${batchTitle(batch)}`} disabled={busy} onChange={runWithTags} className="sr-only" /></label></div>;
}

/** Makes the questions you approved from this batch visible to students. Only those with an answer go live. */
type ArticleBulkResult = { approved: number; withPracticeQuestions: number; skipped: { itemId: string; reason: string }[] };

/** Approves clean AI-drafted articles as drafts, each under its own suggested subject (or one chosen subject). Nothing is published until you publish. */
function ArticleBulkApprove({ batch, subjects, onMessage, onDone }: { batch: Batch; subjects: Subject[]; onMessage: (message: string) => void; onDone: () => void }) {
  const [subjectId, setSubjectId] = React.useState(''); const [busy, setBusy] = React.useState(false);
  async function run(useDraftSubjects: boolean) {
    const where = useDraftSubjects ? 'under the subjects the AI suggested for each' : `under "${subjects.find((subject) => subject.id === subjectId)?.nameEn ?? 'the chosen subject'}"`;
    if (!window.confirm(`Approve all clean pending articles in this batch as drafts ${where}? You should have read a sample of them first. Duplicates and articles with no matching subject stay pending. Nothing is published.`)) return;
    setBusy(true);
    try {
      const result = await apiRequest<ArticleBulkResult>(`/admin/imports/${batch.id}/approve-all`, { method: 'POST', body: JSON.stringify(useDraftSubjects ? { useDraftSubjects: true } : { subjectId }) });
      const { approved, withPracticeQuestions, skipped } = result.data;
      onMessage(`Approved ${approved} articles as drafts (${withPracticeQuestions} with practice questions). ${skipped.length} left pending${skipped.length ? `: ${skipped.slice(0, 5).map((row) => row.reason).join('; ')}${skipped.length > 5 ? '; …' : ''}` : '.'}`);
      onDone();
    } catch (error) { onMessage((error as Error).message); } finally { setBusy(false); }
  }
  return <div className="flex flex-wrap items-center gap-2"><select aria-label={`Subject for bulk approval of ${batchTitle(batch)}`} value={subjectId} onChange={(e) => setSubjectId(e.target.value)} className="field !w-auto"><option value="">Subject…</option>{subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.nameEn}</option>)}</select><button disabled={!subjectId || busy} onClick={() => run(false)} className="min-h-[40px] rounded-full bg-ink px-4 text-sm text-on-ink disabled:opacity-40">{busy ? 'Approving…' : 'Approve all under subject'}</button><button disabled={busy} onClick={() => run(true)} className="min-h-[40px] rounded-full border border-ink px-4 text-sm disabled:opacity-40">Approve with AI-suggested subjects</button></div>;
}

function PublishApproved({ batch, onMessage, onDone }: { batch: Batch; onMessage: (message: string) => void; onDone: () => void }) {
  const [busy, setBusy] = React.useState(false);
  async function run() {
    if (!window.confirm(`Publish the ${batch.counts.APPROVED} approved ${batch.kind === 'ARTICLE' ? 'articles (with their practice questions)' : 'questions'} from this batch to students?${batch.kind === 'ARTICLE' ? '' : ' Questions without an answer stay as drafts.'}`)) return;
    setBusy(true);
    try {
      const result = await apiRequest<{ published: number; skippedNoAnswer: number }>(`/admin/imports/${batch.id}/publish-approved`, { method: 'POST', body: JSON.stringify({}) });
      onMessage(`Published ${result.data.published} ${batch.kind === 'ARTICLE' ? 'articles' : 'questions'}.${result.data.skippedNoAnswer ? ` ${result.data.skippedNoAnswer} stay as drafts because they have no answer.` : ''}`); onDone();
    } catch (error) { onMessage((error as Error).message); } finally { setBusy(false); }
  }
  return <button disabled={busy} onClick={run} className="min-h-[40px] rounded-full bg-pen px-4 text-sm text-on-accent disabled:opacity-40">{busy ? 'Publishing…' : 'Publish approved'}</button>;
}

function tagBody(doc: TagFile) {
  return { meta: { year: doc.meta.year, stage: doc.meta.stage, paperCode: doc.meta.paperCode, tagMethod: doc.meta.tagMethod ?? 'AI-draft' }, tags: doc.tags.map((tag) => ({ questionNumber: tag.questionNumber, format: tag.format, subject: tag.subject, currentAffairsLevel: tag.currentAffairsLevel, caType: tag.caType, reason: tag.reason, confidence: tag.confidence })).map((tag) => Object.fromEntries(Object.entries(tag).filter(([, value]) => value !== null && value !== undefined))) };
}
type TagFile = { meta: { year: number; stage: string; paperCode: string; tagMethod?: string }; tags: Record<string, unknown>[] };
type TagResult = { paper: string; applied: number; skippedReviewed: number; notFound: number[]; subjectSet: number; subjectKept: number; subjectUnknown: string[] };

/** Uploads a tag file made by `affairz pyq tag`: AI-draft labels (pattern, subject, current-affairs level/type) for questions already imported. */
function ApplyTags({ onMessage }: { onMessage: (message: string) => void }) {
  const [errors, setErrors] = React.useState<string[]>([]); const [result, setResult] = React.useState<TagResult>();
  async function upload(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]; event.target.value = ''; if (!file) return; setErrors([]); setResult(undefined);
    if (file.size > 900 * 1024) { setErrors(['That file is too large for one upload (limit about 900 KB).']); return; }
    try {
      const doc = JSON.parse(await file.text()) as TagFile;
      const body = tagBody(doc);
      const response = await apiRequest<TagResult>('/admin/pyqs/tags', { method: 'POST', body: JSON.stringify(body) });
      setResult(response.data); onMessage(`Tags applied to ${response.data.paper}: ${response.data.applied} questions.`);
    } catch (error) { setErrors(error instanceof SyntaxError || error instanceof TypeError ? ['That is not a tag file made by "affairz pyq tag".'] : [(error as Error).message, ...formatIssues(error instanceof ApiError ? error.issues : undefined)]); }
  }
  return <section className="space-y-3 card p-6"><h2 className="text-2xl">Apply pattern tags</h2><p className="text-sm text-slate-600">Upload a tag file (AI draft) for a paper that is already imported. It sets each question's pattern, current-affairs level and type, and fills an empty subject. Subjects already set and tags marked reviewed are kept. Nothing is published and no answers change.</p><label className="block text-sm font-semibold" htmlFor="tag-file">Tag file (JSON)</label><input id="tag-file" type="file" accept=".json,application/json" onChange={upload} className="block text-sm" />{errors.length > 0 && <div role="alert" className="space-y-1 rounded-lg bg-red-50 p-2 text-sm text-red-700">{errors.map((line, i) => <p key={i}>{line}</p>)}</div>}{result && <p role="status" className="rounded-lg bg-green-50 p-2 text-sm text-green-800">{result.paper}: applied {result.applied}, kept reviewed {result.skippedReviewed}, not found {result.notFound.length ? `${result.notFound.length} (question numbers not imported yet, e.g. ${result.notFound.slice(0, 8).join(', ')})` : 'none'}; subject set {result.subjectSet}, kept {result.subjectKept}{result.subjectUnknown.length ? `, unknown subjects: ${result.subjectUnknown.join(', ')}` : ''}.</p>}</section>;
}
