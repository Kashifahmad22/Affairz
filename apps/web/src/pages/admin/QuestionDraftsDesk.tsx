import * as React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, apiRequest } from '../../lib/api';
import { formatLabels, labelFor } from '../../lib/patternLabels';

type Draft = { id: string; format: string; questionEn: string; options: { label: string; textEn: string }[]; correctLabel: string; explanationEn: string; currentAffair: { id: string; headlineEn: string; publishedAt: string } };
type UploadResult = { added: number; duplicates: number; unmatched: string[]; unmatchedCount: number };

type Flagged = { id: string; format: string; published: boolean; questionEn: string; options: { label: string; textEn: string; problem?: string }[]; correctLabel: string; explanationEn: string; currentAffair: { id: string; headlineEn: string }; problem?: string };

/** Finds questions whose English text has Hindi or other Indian-script words mixed in, so they can be removed. */
function LanguageCheck() {
  const client = useQueryClient();
  const [run, setRun] = React.useState(false);
  const [message, setMessage] = React.useState('');
  const audit = useQuery({ queryKey: ['question-audit'], queryFn: () => apiRequest<Flagged[]>('/admin/news/question-audit'), enabled: run });
  const remove = useMutation({
    mutationFn: (id: string) => apiRequest(`/admin/news/practice-questions/${id}`, { method: 'DELETE' }),
    onSuccess: () => { setMessage('Question removed.'); void client.invalidateQueries({ queryKey: ['question-audit'] }); void client.invalidateQueries({ queryKey: ['news-months'] }); },
    onError: () => setMessage('That did not work. Try again.'),
  });
  const bulk = useMutation({
    mutationFn: (ids: string[]) => apiRequest<{ deleted: number }>('/admin/news/practice-questions/bulk-delete', { method: 'POST', body: JSON.stringify({ ids }) }),
    onSuccess: (response) => { setMessage(`Removed ${response.data.deleted} question${response.data.deleted === 1 ? '' : 's'}.`); void client.invalidateQueries({ queryKey: ['question-audit'] }); void client.invalidateQueries({ queryKey: ['news-months'] }); },
    onError: () => setMessage('That did not work. Try again.'),
  });
  const rows = audit.data?.data ?? [];
  const meta = audit.data?.meta as { checked?: number; flagged?: number } | undefined;
  const incomplete = rows.filter((row) => /without the (lists|events)/.test(row.problem ?? ''));
  return <section aria-label="Question check" className="card space-y-3 p-4">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h3>Question check</h3><p className="text-sm text-slate-600">Finds questions with Hindi words mixed into the English text, and match or chronology questions that lost their lists, live or draft.</p></div><button type="button" onClick={() => { setRun(true); void audit.refetch(); }} className="btn-ghost" disabled={audit.isFetching}>{audit.isFetching ? 'Checking…' : 'Check all questions'}</button></div>
    {message && <p role="status" className="rounded-xl bg-pen-soft p-3 text-sm">{message}</p>}
    {audit.isError && <p role="alert" className="rounded-xl bg-red-50 p-3 text-red-700">Could not run the check.</p>}
    {audit.isSuccess && <p className="text-sm font-medium">{meta?.checked ?? 0} questions checked · {rows.length === 0 ? 'all fine' : `${rows.length} need fixing`}</p>}
    {incomplete.length > 0 && <button type="button" disabled={bulk.isPending} onClick={() => { if (window.confirm(`Remove all ${incomplete.length} questions that have no lists to match or events to arrange? Students cannot answer them. This cannot be undone.`)) bulk.mutate(incomplete.map((row) => row.id)); }} className="btn-ghost text-bad">Remove all {incomplete.length} incomplete questions</button>}
    <ul className="space-y-3">{rows.map((row) => <li key={row.id} className="space-y-2 rounded-xl border border-bad/40 p-3">
      <p className="text-sm text-slate-600">{row.currentAffair.headlineEn} · {row.published ? 'live' : 'draft'}{row.problem ? ` · ${row.problem}` : ''}</p>
      <p className="whitespace-pre-line font-medium">{row.questionEn}</p>
      <button type="button" disabled={remove.isPending} onClick={() => { if (window.confirm('Remove this question for good?')) remove.mutate(row.id); }} className="btn-ghost min-h-[40px] text-bad">Remove question</button>
    </li>)}</ul>
  </section>;
}

/** Admin: extra AI-written questions for articles that are already live. Nothing here reaches students until it is published. */
export function QuestionDraftsDesk() {
  const client = useQueryClient();
  const [page, setPage] = React.useState(1);
  const [notice, setNotice] = React.useState('');
  const drafts = useQuery({ queryKey: ['question-drafts', page], queryFn: () => apiRequest<Draft[]>(`/admin/news/question-drafts?page=${page}`), placeholderData: (previous) => previous });
  const refresh = () => { void client.invalidateQueries({ queryKey: ['question-drafts'] }); void client.invalidateQueries({ queryKey: ['news-months'] }); };
  const upload = useMutation({
    mutationFn: async (file: File) => (await apiRequest<UploadResult>('/admin/news/question-drafts', { method: 'POST', body: await file.text() })).data,
    onSuccess: (result) => { setNotice(`Added ${result.added} draft question${result.added === 1 ? '' : 's'}${result.duplicates ? `, skipped ${result.duplicates} already on the article` : ''}${result.unmatchedCount ? `. ${result.unmatchedCount} article headline${result.unmatchedCount === 1 ? '' : 's'} did not match a published article (for example: ${result.unmatched.slice(0, 2).join('; ')})` : ''}.`); setPage(1); refresh(); },
    onError: (error) => setNotice(error instanceof ApiError ? `Could not read that file: ${error.issues?.[0] ? `${error.issues[0].path?.join('.')} ${error.issues[0].message}` : error.message}` : 'Could not upload that file.'),
  });
  const act = useMutation({
    mutationFn: ({ action, body }: { action: 'publish' | 'discard'; body: object }) => apiRequest<{ published?: number; discarded?: number }>(`/admin/news/question-drafts/${action}`, { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: (response, { action }) => { setNotice(action === 'publish' ? `Published ${response.data.published} question${response.data.published === 1 ? '' : 's'}.` : `Discarded ${response.data.discarded}.`); refresh(); },
    onError: () => setNotice('That did not work. Try again.'),
  });
  const rows = drafts.data?.data ?? [];
  const total = drafts.data?.meta?.total ?? 0;
  const totalPages = drafts.data?.meta?.totalPages ?? 1;
  const busy = act.isPending || upload.isPending;
  return <div className="space-y-5">
    <div><h2 className="text-2xl">Question drafts</h2><p className="mt-1 max-w-2xl text-slate-600">Extra practice questions for articles that are already published. They are AI-written and stay hidden from students until you publish them. Check the answer and the explanation against the article first.</p></div>
    <label className="card block p-4"><span className="text-sm font-medium">Upload a questions file (the <code>more-questions</code> output)</span><input type="file" accept="application/json,.json" disabled={busy} onChange={(event) => { const file = event.target.files?.[0]; if (file) upload.mutate(file); event.target.value = ''; }} className="mt-2 block w-full text-sm" /></label>
    <LanguageCheck />
    {notice && <p role="status" className="rounded-xl bg-pen-soft p-3 text-sm">{notice}</p>}
    <div className="flex flex-wrap items-center justify-between gap-3"><p className="font-medium">{total} draft question{total === 1 ? '' : 's'} waiting</p>
      {total > 0 && <div className="flex flex-wrap gap-2"><button type="button" disabled={busy} onClick={() => { if (window.confirm(`Publish all ${total} draft questions? Students will see them straight away.`)) act.mutate({ action: 'publish', body: { all: true } }); }} className="btn-primary">Publish all {total}</button><button type="button" disabled={busy} onClick={() => { if (window.confirm(`Discard all ${total} draft questions? This cannot be undone.`)) act.mutate({ action: 'discard', body: { all: true } }); }} className="btn-ghost">Discard all</button></div>}</div>
    {drafts.isError && <p role="alert" className="rounded-xl bg-red-50 p-3 text-red-700">Could not load the drafts.</p>}
    {drafts.isSuccess && rows.length === 0 && <p className="card p-5">No drafts waiting.</p>}
    <ul className="space-y-4">{rows.map((draft) => <li key={draft.id} className="card space-y-3 p-4">
      <p className="text-sm text-slate-600">{draft.currentAffair.headlineEn} · {labelFor(formatLabels, draft.format)}</p>
      <p className="whitespace-pre-line font-medium">{draft.questionEn}</p>
      <ul className="space-y-1 text-sm">{draft.options.map((option) => <li key={option.label} className={option.label === draft.correctLabel ? 'font-semibold text-ok' : ''}>{option.label}. {option.textEn}{option.label === draft.correctLabel ? '  (answer)' : ''}</li>)}</ul>
      <p className="text-sm text-slate-700">{draft.explanationEn}</p>
      <div className="flex gap-2"><button type="button" disabled={busy} onClick={() => act.mutate({ action: 'publish', body: { ids: [draft.id] } })} className="btn-primary">Publish</button><button type="button" disabled={busy} onClick={() => act.mutate({ action: 'discard', body: { ids: [draft.id] } })} className="btn-ghost">Discard</button></div>
    </li>)}</ul>
    {totalPages > 1 && <nav aria-label="Pages" className="flex items-center justify-between"><button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)} className="btn-ghost disabled:opacity-40">Previous</button><span className="text-sm text-slate-600">Page {page} of {totalPages}</span><button type="button" disabled={page >= totalPages} onClick={() => setPage(page + 1)} className="btn-ghost disabled:opacity-40">Next</button></nav>}
  </div>;
}
