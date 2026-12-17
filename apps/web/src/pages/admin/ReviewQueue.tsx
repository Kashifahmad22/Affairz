import * as React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, apiRequest } from '../../lib/api';
import { formatIssues } from '../../lib/formatIssues';

const maxBytes = 10 * 1024 * 1024;
import { ReviewItem, type Examination, type ImportItemRow, type Subject, type SubjectSuggestion } from './ReviewItem';

type Batch = { id: string; kind: string; fileName?: string | null; itemCount: number; createdAt: string; counts: { PENDING: number; APPROVED: number; REJECTED: number } };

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
    <section className="space-y-3 rounded-2xl bg-white p-6"><h2 className="text-2xl">Import a document</h2><p className="text-sm text-slate-500">Upload an import JSON (format v1). Nothing goes live until you approve each item; approved items are created as drafts.</p><input type="file" accept=".json,application/json" aria-label="Import file" onChange={upload} className="block text-sm" />{uploadError.length > 0 && <div role="alert" className="space-y-1 rounded-lg bg-red-50 p-2 text-sm text-red-700">{uploadError.map((line, i) => <p key={i}>{line}</p>)}</div>}</section>
    <section><h2 className="mb-3 text-2xl">Batches</h2><div className="space-y-3">{batches.data?.data.map((batch) => <div className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-5 ${batch.id === batchId ? 'ring-2 ring-saffron' : ''}`} key={batch.id}><div><h3 className="text-lg">{batch.kind} · {batch.fileName ?? 'unnamed file'}</h3><p className="text-sm text-slate-500">{new Date(batch.createdAt).toLocaleString()} · {batch.itemCount} items · {batch.counts.PENDING} pending · {batch.counts.APPROVED} approved · {batch.counts.REJECTED} rejected</p></div><div className="flex flex-wrap items-center gap-2">{batch.kind === 'PYQ' && batch.counts.APPROVED > 0 && <PublishApproved batch={batch} onMessage={onMessage} onDone={refresh} />}{batch.kind === 'PYQ' && batch.counts.PENDING > 0 && <BulkApprove batch={batch} subjects={subjects.data?.data ?? []} onMessage={onMessage} onDone={refresh} />}<button onClick={() => setBatchId(batch.id === batchId ? undefined : batch.id)} className="rounded-full border px-3 py-1 text-sm">{batch.id === batchId ? 'Hide items' : 'Review items'}</button></div></div>)}{batches.data && !batches.data.data.length && <p className="text-sm text-slate-500">No imports yet.</p>}</div></section>
    {batchId && <section className="space-y-3"><div className="flex items-center justify-between"><h2 className="text-2xl">Items</h2><select aria-label="Item status filter" value={status} onChange={(e) => setStatus(e.target.value)} className="rounded-lg border p-2 text-sm"><option value="">All</option><option value="PENDING">Pending</option><option value="APPROVED">Approved</option><option value="REJECTED">Rejected</option></select></div>{items.data?.data.map((item) => <ReviewItem key={`${item.id}-${suggestions.data?.data[item.id]?.subjectId ?? 'none'}`} item={item} subjects={subjects.data?.data ?? []} exams={exams.data?.data ?? []} suggestion={suggestions.data?.data[item.id]} onChanged={refresh} />)}</section>}
  </div>;
}

type BulkResult = { approved: number; skipped: { itemId: string; questionNumber: number | null; reason: string }[]; pendingLeft: number };

/** Approves every clean pending question of a batch as a draft; flagged, duplicate and unanswered ones stay pending for a person. */
function BulkApprove({ batch, subjects, onMessage, onDone }: { batch: Batch; subjects: Subject[]; onMessage: (message: string) => void; onDone: () => void }) {
  const [subjectId, setSubjectId] = React.useState(''); const [busy, setBusy] = React.useState(false);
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
  return <div className="flex items-center gap-2"><select aria-label={`Subject for bulk approval of ${batch.fileName ?? batch.id}`} value={subjectId} onChange={(e) => setSubjectId(e.target.value)} className="rounded-lg border p-1.5 text-sm"><option value="">Subject…</option>{subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.nameEn}</option>)}</select><button disabled={!subjectId || busy} onClick={() => run()} className="rounded-full bg-ink px-3 py-1 text-sm text-white disabled:opacity-40">{busy ? 'Approving…' : 'Approve all clean'}</button><button disabled={busy} onClick={() => run(true)} className="rounded-full border border-ink px-3 py-1 text-sm disabled:opacity-40">Approve confident suggestions</button></div>;
}

/** Makes the questions you approved from this batch visible to students. Only those with an answer go live. */
function PublishApproved({ batch, onMessage, onDone }: { batch: Batch; onMessage: (message: string) => void; onDone: () => void }) {
  const [busy, setBusy] = React.useState(false);
  async function run() {
    if (!window.confirm(`Publish the ${batch.counts.APPROVED} approved questions from this batch to students? Questions without an answer stay as drafts.`)) return;
    setBusy(true);
    try {
      const result = await apiRequest<{ published: number; skippedNoAnswer: number }>(`/admin/imports/${batch.id}/publish-approved`, { method: 'POST', body: JSON.stringify({}) });
      onMessage(`Published ${result.data.published} questions.${result.data.skippedNoAnswer ? ` ${result.data.skippedNoAnswer} stay as drafts because they have no answer.` : ''}`); onDone();
    } catch (error) { onMessage((error as Error).message); } finally { setBusy(false); }
  }
  return <button disabled={busy} onClick={run} className="rounded-full bg-saffron px-3 py-1 text-sm text-white disabled:opacity-40">{busy ? 'Publishing…' : 'Publish approved'}</button>;
}
