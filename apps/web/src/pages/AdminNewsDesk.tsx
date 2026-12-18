import * as React from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { apiRequest } from '../lib/api';
import { Field, fieldClass } from '../components/Field';
import type { Source } from './admin/SourcesDesk';
import { archiveConfirmText, archiveRequest, blankNewsForm, saveRequest, statusRequest, validateNewsForm, type ApiCall, type NewsAction, type NewsForm, type NewsFormErrors } from './adminNews';

type Article = { id: string; headlineEn: string; headlineHi?: string | null; summaryEn: string; summaryHi?: string | null; contentEn: string; contentHi?: string | null; sourceName: string; sourceUrl?: string | null; sourceId?: string | null; originalUrl?: string | null; contentKind?: string; sourceText?: string | null; category?: string | null; publishedAt: string; status: string; publicationStatus: string; subjects?: { subjectId: string; subject: { nameEn: string } }[]; topics?: { topicId: string; topic: { nameEn: string } }[]; examinations?: { examinationId: string; examination: { code: string } }[] };
type Exam = { id: string; code: string };
type Subject = { id: string; nameEn: string; topics: { id: string; nameEn: string }[] };

const call = ({ path, init }: ApiCall) => apiRequest(path, init);
const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((item) => item !== id) : [...list, id]);
const publicationLabel: Record<string, string> = { DRAFT: 'Draft', PUBLISHED: 'Published', ARCHIVED: 'Archived (hidden from students)' };

function CheckList({ legend, hint, error, children }: { legend: string; hint?: string; error?: string; children: React.ReactNode }) {
  return <fieldset className="rounded-xl border p-3"><legend className="px-1 text-sm font-semibold text-ink">{legend}</legend>{hint && <p className="mb-2 text-sm text-slate-600">{hint}</p>}<div className="flex flex-wrap gap-x-4">{children}</div>{error && <p role="alert" className="mt-1 text-sm text-bad">{error}</p>}</fieldset>;
}
const Check = ({ label, checked, onChange }: { label: string; checked: boolean; onChange: () => void }) => <label className="flex min-h-[40px] items-center gap-2 text-sm"><input type="checkbox" checked={checked} onChange={onChange} className="h-5 w-5" />{label}</label>;

export function AdminNewsDesk({ exams, onMessage }: { exams: Exam[]; onMessage: (message: string) => void }) {
  const [filters, setFilters] = React.useState({ search: '', category: '', status: '', publicationStatus: '', examinationId: '' });
  const [form, setForm] = React.useState<NewsForm>(blankNewsForm); const [editingId, setEditingId] = React.useState<string>(); const [errors, setErrors] = React.useState<NewsFormErrors>({});
  const sources = useQuery({ queryKey: ['admin-sources'], queryFn: () => apiRequest<Source[]>('/admin/sources') });
  const subjects = useQuery({ queryKey: ['catalog-subjects'], queryFn: () => apiRequest<Subject[]>('/catalog/subjects') });
  const params = new URLSearchParams(Object.entries(filters).filter(([, value]) => value));
  const articles = useQuery({ queryKey: ['admin-news-desk', filters], queryFn: () => apiRequest<Article[]>(`/admin/news?${params}`) });
  const subjectList = subjects.data?.data ?? [];
  const topicSubject = (topicId: string) => subjectList.find((subject) => subject.topics.some((topic) => topic.id === topicId))?.id;
  const reset = () => { setEditingId(undefined); setForm(blankNewsForm()); setErrors({}); };
  const save = useMutation({ mutationFn: () => call(saveRequest(form, editingId)), onSuccess: () => { onMessage('Article saved.'); reset(); articles.refetch(); }, onError: (error) => onMessage(`Could not save the article: ${error.message}`) });
  const action = useMutation({ mutationFn: ({ id, type }: { id: string; type: NewsAction }) => call(statusRequest(id, type)), onSuccess: (_data, { type }) => { onMessage(type === 'publish' ? 'Article published.' : 'Article verified.'); articles.refetch(); }, onError: (error) => onMessage(`Could not update the article: ${error.message}`) });
  const archive = useMutation({ mutationFn: (id: string) => call(archiveRequest(id)), onSuccess: () => { onMessage('Article archived. Students no longer see it. Use Publish to bring it back.'); articles.refetch(); }, onError: (error) => onMessage(`Could not archive the article: ${error.message}`) });
  const update = (key: keyof NewsForm) => (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setForm({ ...form, [key]: event.target.value });
  const toggleSubject = (id: string) => { const next = toggle(form.subjectIds, id); const keep = new Set(subjectList.filter((subject) => next.includes(subject.id)).flatMap((subject) => subject.topics.map((topic) => topic.id))); setForm({ ...form, subjectIds: next, topicIds: form.topicIds.filter((topicId) => keep.has(topicId)) }); };
  const submit = (event: React.FormEvent) => { event.preventDefault(); const found = validateNewsForm(form, topicSubject); setErrors(found); if (Object.keys(found).length) { onMessage('Fix the highlighted fields, then save again.'); return; } save.mutate(); };
  const load = (item: Article) => { setEditingId(item.id); setErrors({}); setForm({ ...blankNewsForm(), headlineEn: item.headlineEn, headlineHi: item.headlineHi ?? '', summaryEn: item.summaryEn, summaryHi: item.summaryHi ?? '', contentEn: item.contentEn, contentHi: item.contentHi ?? '', sourceId: item.sourceId ?? '', contentKind: item.contentKind ?? 'EDITORIAL', originalUrl: item.originalUrl ?? '', sourceUrl: item.sourceUrl ?? '', sourceText: item.sourceText ?? '', category: item.category ?? '', publishedAt: item.publishedAt.slice(0, 10), subjectIds: item.subjects?.map((row) => row.subjectId) ?? [], topicIds: item.topics?.map((row) => row.topicId) ?? [], examinationIds: item.examinations?.map((row) => row.examinationId) ?? [] }); };
  const chosenSubjects = subjectList.filter((subject) => form.subjectIds.includes(subject.id));
  const filterClass = 'rounded-xl border p-3 min-h-[44px]';
  return <div className="space-y-6">
    <div className="grid gap-2 md:grid-cols-5">
      <input aria-label="Search articles" value={filters.search} onChange={(e) => setFilters({ ...filters, search: e.target.value })} placeholder="Search" className={filterClass} />
      <input aria-label="Category filter" value={filters.category} onChange={(e) => setFilters({ ...filters, category: e.target.value })} placeholder="Category" className={filterClass} />
      <select aria-label="Verification status filter" value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })} className={filterClass}><option value="">Verification</option><option value="DRAFT">Draft</option><option value="PENDING_REVIEW">Review</option><option value="VERIFIED">Verified</option></select>
      <select aria-label="Publication status filter" value={filters.publicationStatus} onChange={(e) => setFilters({ ...filters, publicationStatus: e.target.value })} className={filterClass}><option value="">Publication</option><option value="DRAFT">Draft</option><option value="PUBLISHED">Published</option><option value="ARCHIVED">Archived</option></select>
      <select aria-label="Examination filter" value={filters.examinationId} onChange={(e) => setFilters({ ...filters, examinationId: e.target.value })} className={filterClass}><option value="">Examination</option>{exams.map((exam) => <option key={exam.id} value={exam.id}>{exam.code}</option>)}</select>
    </div>
    <div className="grid gap-8 lg:grid-cols-[1fr_1.2fr]">
      <form onSubmit={submit} noValidate className="grid gap-4 card p-6"><h2 className="text-2xl">{editingId ? 'Edit article' : 'Create article'}</h2>
        <fieldset className="grid gap-4 rounded-xl border p-4"><legend className="px-1 text-sm font-semibold text-ink">English</legend>
          <Field label="Headline" error={errors.headlineEn}><input required maxLength={300} value={form.headlineEn} onChange={update('headlineEn')} className={fieldClass} /></Field>
          <Field label="Summary" hint="Two or three lines shown on the card." error={errors.summaryEn}><textarea required value={form.summaryEn} onChange={update('summaryEn')} rows={3} className={fieldClass} /></Field>
          <Field label="Article text" hint="Your own-wording explanation for students." error={errors.contentEn}><textarea required value={form.contentEn} onChange={update('contentEn')} rows={5} className={fieldClass} /></Field>
        </fieldset>
        <fieldset className="grid gap-4 rounded-xl border p-4"><legend className="px-1 text-sm font-semibold text-ink">Hindi (optional)</legend>
          <Field label="Headline (Hindi)"><input lang="hi" value={form.headlineHi} onChange={update('headlineHi')} className={fieldClass} /></Field>
          <Field label="Summary (Hindi)"><textarea lang="hi" value={form.summaryHi} onChange={update('summaryHi')} rows={3} className={fieldClass} /></Field>
          <Field label="Article text (Hindi)"><textarea lang="hi" value={form.contentHi} onChange={update('contentHi')} rows={4} className={fieldClass} /></Field>
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Source" error={errors.sourceId}><select required value={form.sourceId} onChange={update('sourceId')} className={fieldClass}><option value="">Choose a source</option>{sources.data?.data.filter((item) => item.active || item.id === form.sourceId).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
          <Field label="Content kind"><select value={form.contentKind} onChange={update('contentKind')} className={fieldClass}><option value="EDITORIAL">Editorial</option><option value="NEWS">News</option><option value="EXPLAINER">Explainer</option></select></Field>
          <Field label="Publication date" error={errors.publishedAt}><input required type="date" value={form.publishedAt} onChange={update('publishedAt')} className={fieldClass} /></Field>
          <Field label="Category" hint="Optional."><input value={form.category} onChange={update('category')} className={fieldClass} /></Field>
          <Field label="Original article link" hint="Optional. Starts with https://" error={errors.originalUrl}><input type="url" inputMode="url" value={form.originalUrl} onChange={update('originalUrl')} className={fieldClass} /></Field>
          <Field label="Source link" hint="Optional. Starts with https://" error={errors.sourceUrl}><input type="url" inputMode="url" value={form.sourceUrl} onChange={update('sourceUrl')} className={fieldClass} /></Field>
        </div>
        <CheckList legend="Examinations" hint="Which exams this article is useful for.">{exams.map((exam) => <Check key={exam.id} label={exam.code} checked={form.examinationIds.includes(exam.id)} onChange={() => setForm({ ...form, examinationIds: toggle(form.examinationIds, exam.id) })} />)}{!exams.length && <p className="text-sm text-slate-600">No examinations available.</p>}</CheckList>
        <CheckList legend="Subjects" hint="Choose the subjects first. Their topics then appear below.">{subjectList.map((subject) => <Check key={subject.id} label={subject.nameEn} checked={form.subjectIds.includes(subject.id)} onChange={() => toggleSubject(subject.id)} />)}{subjects.isError && <p role="alert" className="text-sm text-bad">Could not load subjects.</p>}{subjects.isSuccess && !subjectList.length && <p className="text-sm text-slate-600">No subjects yet.</p>}</CheckList>
        <CheckList legend="Topics" hint={chosenSubjects.length ? undefined : 'Select a subject to choose its topics.'} error={errors.topicIds}>{chosenSubjects.flatMap((subject) => subject.topics.map((topic) => <Check key={topic.id} label={`${topic.nameEn} (${subject.nameEn})`} checked={form.topicIds.includes(topic.id)} onChange={() => setForm({ ...form, topicIds: toggle(form.topicIds, topic.id) })} />))}</CheckList>
        <Field label="Private source text" hint="Never shown to students unless the source is licensed for full text."><textarea value={form.sourceText} onChange={update('sourceText')} rows={4} className={fieldClass} /></Field>
        <div className="flex flex-wrap gap-2"><button type="submit" disabled={save.isPending} className="btn-primary">{save.isPending ? 'Saving…' : 'Save article'}</button>{editingId && <button type="button" onClick={reset} className="btn-ghost">Cancel</button>}</div>
      </form>
      <section><h2 className="mb-3 text-2xl">Articles</h2>
        {articles.isError && <p role="alert" className="mb-3 text-sm text-bad">Could not load articles.</p>}
        <div className="space-y-3">{articles.data?.data.map((item) => <div className="card p-5" key={item.id}><h3 className="text-lg">{item.headlineEn}</h3>
          <p className="text-sm text-slate-600">{item.status} · {publicationLabel[item.publicationStatus] ?? item.publicationStatus}</p>
          {!!(item.subjects?.length || item.topics?.length || item.examinations?.length) && <p className="mt-1 text-sm text-slate-600">{[...(item.examinations ?? []).map((row) => row.examination.code), ...(item.subjects ?? []).map((row) => row.subject.nameEn), ...(item.topics ?? []).map((row) => row.topic.nameEn)].join(' · ')}</p>}
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={() => load(item)} className="btn-ghost min-h-[40px] px-4 text-sm">Edit / preview</button>
            {item.status !== 'VERIFIED' && <button type="button" disabled={action.isPending} onClick={() => action.mutate({ id: item.id, type: 'verify' })} className="btn-ghost min-h-[40px] px-4 text-sm">Verify</button>}
            {item.publicationStatus !== 'PUBLISHED' && <button type="button" disabled={action.isPending} onClick={() => action.mutate({ id: item.id, type: 'publish' })} className="btn-ghost min-h-[40px] border-pen px-4 text-sm text-pen">{item.publicationStatus === 'ARCHIVED' ? 'Publish again' : 'Publish'}</button>}
            {item.publicationStatus === 'PUBLISHED' && <button type="button" disabled={archive.isPending} onClick={() => { if (window.confirm(archiveConfirmText(item.headlineEn))) archive.mutate(item.id); }} className="btn-ghost min-h-[40px] border-red-200 px-4 text-sm text-red-700">Archive</button>}
          </div></div>)}
          {articles.data && !articles.data.data.length && <p className="text-sm text-slate-600">No articles match.</p>}</div>
      </section>
    </div>
  </div>;
}
