import * as React from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { useMe, useSignedIn } from '../lib/session';
import { Field, fieldClass } from '../components/Field';
import { ApiError, apiRequest } from '../lib/api';
import { MappingDesk as SearchMappingDesk } from './MappingDesk';
import { AdminNewsDesk } from './AdminNewsDesk';
import { AdminPyqDesk } from './AdminPyqDesk';
import { SourcesDesk } from './admin/SourcesDesk';
import { ReviewQueue } from './admin/ReviewQueue';
import { EvaluationDesk } from './admin/EvaluationDesk';
import { StudentsDesk } from './admin/StudentsDesk';
import { QuestionDraftsDesk } from './admin/QuestionDraftsDesk';

type Counts = { articles: number; draftArticles: number; reviewArticles: number; publishedArticles: number; pyqs: number; reviewPyqs: number; publishedPyqs: number };
type Article = { id: string; headlineEn: string };
type Examination = { id: string; code: string; name: string };
type Subject = { id: string; nameEn: string; topics: { id: string; nameEn: string }[] };


export type AdminAccess = { kind: 'checking' } | { kind: 'anonymous' } | { kind: 'student' } | { kind: 'error' } | { kind: 'granted' };

/** Decides what /admin may show, using only the signed-in flag and the session query: no admin API call is possible before this says "granted". */
export function resolveAdminAccess(signedIn: boolean, me: { isPending: boolean; isError: boolean; error?: unknown; data?: { role: string } }): AdminAccess {
  if (!signedIn) return { kind: 'anonymous' };
  if (me.isPending) return { kind: 'checking' };
  if (me.isError) return me.error instanceof ApiError && me.error.status === 401 ? { kind: 'anonymous' } : { kind: 'error' };
  return me.data?.role === 'ADMIN' ? { kind: 'granted' } : { kind: 'student' };
}

/** The access-denied states: an h1, what happened, and where to go next. */
export function AdminDenied({ kind, onRetry }: { kind: 'anonymous' | 'student' | 'error'; onRetry?: () => void }) {
  const copy = {
    anonymous: { title: 'Sign in to continue', body: 'The content desk is for Affairz editors. Sign in with an editor account to open it.' },
    student: { title: 'Editors only', body: 'Your account does not have access to the content desk. You can keep studying from the home page.' },
    error: { title: 'Could not check your access', body: 'We could not confirm your account just now. Check your connection and try again.' },
  }[kind];
  return <section aria-labelledby="admin-denied-title" className="mx-auto max-w-xl space-y-4 card p-6 text-center">
    <h1 id="admin-denied-title" className="text-3xl">{copy.title}</h1>
    <p role="alert" className="mx-auto text-slate-600">{copy.body}</p>
    <div className="flex flex-wrap justify-center gap-3">
      {kind === 'anonymous' && <Link to="/login?next=%2Fadmin" className="btn-primary">Sign in</Link>}
      {kind === 'error' && <button type="button" onClick={onRetry} className="btn-primary">Try again</button>}
      <Link to="/" className="btn-ghost">Back to home</Link>
    </div>
  </section>;
}

/** Renders the shell only for an admin; everyone else gets the denied screen and nothing admin-only is mounted, so no admin request is made. */
export function AdminGate({ access, shell, onRetry }: { access: AdminAccess; shell: () => React.ReactNode; onRetry?: () => void }) {
  if (access.kind === 'checking') return <p role="status" className="p-4">Checking admin access…</p>;
  if (access.kind === 'granted') return <>{shell()}</>;
  return <AdminDenied kind={access.kind} onRetry={onRetry} />;
}

export function Admin() {
  const signedIn = useSignedIn();
  const me = useMe();
  return <AdminGate access={resolveAdminAccess(signedIn, me)} shell={() => <AdminShell />} onRetry={() => { void me.refetch(); }} />;
}

type TabKey = 'overview' | 'news' | 'pyq' | 'catalog' | 'mapping' | 'sources' | 'review' | 'evaluation' | 'students' | 'drafts';
const tabs: readonly (readonly [TabKey, string])[] = [['overview', 'Overview'], ['news', 'News CMS'], ['pyq', 'PYQ editor'], ['catalog', 'Subjects & topics'], ['mapping', 'Mapping desk'], ['sources', 'Sources'], ['review', 'Review queue'], ['evaluation', 'Evaluation'], ['drafts', 'Question drafts'], ['students', 'Students']];

/** WAI-ARIA tabs: arrow keys, Home and End move between tabs; only the active tab is in the tab order. */
export function AdminTabs({ value, onChange }: { value: TabKey; onChange: (key: TabKey) => void }) {
  const refs = React.useRef<Record<string, HTMLButtonElement | null>>({});
  const onKeyDown = (event: React.KeyboardEvent) => {
    const index = tabs.findIndex(([key]) => key === value);
    const next = event.key === 'ArrowRight' ? (index + 1) % tabs.length : event.key === 'ArrowLeft' ? (index - 1 + tabs.length) % tabs.length : event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : -1;
    if (next < 0) return;
    event.preventDefault();
    const key = tabs[next][0];
    onChange(key);
    refs.current[key]?.focus();
  };
  return <div aria-label="Admin sections" role="tablist" onKeyDown={onKeyDown} className="rail">{tabs.map(([key, label]) => <button type="button" role="tab" id={`admin-tab-${key}`} aria-selected={value === key} aria-controls={`admin-panel-${key}`} tabIndex={value === key ? 0 : -1} ref={(node) => { refs.current[key] = node; }} onClick={() => onChange(key)} className={`min-h-[44px] rounded-full border px-4 text-sm font-medium ${value === key ? 'border-ink bg-ink text-on-ink' : 'border-line bg-surface text-slate-700'}`} key={key}>{label}</button>)}</div>;
}

function AdminShell() {
  const [tab, setTab] = React.useState<TabKey>('overview');
  const [message, setMessage] = React.useState('');
  const [catalog, setCatalog] = React.useState(emptyCatalog);
  const counts = useQuery({ queryKey: ['admin-dashboard'], queryFn: () => apiRequest<Counts>('/admin/dashboard') });
  const articles = useQuery({ queryKey: ['admin-news'], queryFn: () => apiRequest<Article[]>('/admin/news') });
  const exams = useQuery({ queryKey: ['examinations'], queryFn: () => apiRequest<Examination[]>('/catalog/examinations') });
  const subjects = useQuery({ queryKey: ['subjects'], queryFn: () => apiRequest<Subject[]>('/catalog/subjects') });
  const saveSubject = useMutation({ mutationFn: () => apiRequest('/admin/subjects', { method: 'POST', body: JSON.stringify({ nameEn: catalog.subject.trim(), nameHi: catalog.subjectHi.trim() || undefined, examinationIds: catalog.examId ? [catalog.examId] : [] }) }), onSuccess: () => { setMessage('Subject saved.'); subjects.refetch(); setCatalog({ ...catalog, subject: '', subjectHi: '' }); }, onError: (error) => setMessage(error.message) });
  const saveTopic = useMutation({ mutationFn: () => apiRequest('/admin/topics', { method: 'POST', body: JSON.stringify({ subjectId: catalog.subjectId, nameEn: catalog.topic.trim() }) }), onSuccess: () => { setMessage('Topic saved.'); subjects.refetch(); setCatalog({ ...catalog, topic: '' }); }, onError: (error) => setMessage(error.message) });
  return <section className="space-y-7"><header><p className="text-sm font-semibold text-pen">Admin / Content desk</p><h1 className="mt-2">Editorial control room</h1></header><AdminTabs value={tab} onChange={setTab} />{message && <p role="status" className="rounded-xl bg-pen-soft p-3 text-sm">{message}</p>}<div role="tabpanel" id={`admin-panel-${tab}`} aria-labelledby={`admin-tab-${tab}`} tabIndex={0}>{tab === 'overview' && <Overview counts={counts.data?.data} />}{tab === 'news' && <AdminNewsDesk exams={exams.data?.data ?? []} onMessage={setMessage} />}{tab === 'pyq' && <AdminPyqDesk exams={exams.data?.data ?? []} onMessage={setMessage} />}{tab === 'catalog' && <Catalog value={catalog} setValue={setCatalog} subjects={subjects.data?.data ?? []} exams={exams.data?.data ?? []} onSubject={() => saveSubject.mutate()} onTopic={() => saveTopic.mutate()} busy={saveSubject.isPending || saveTopic.isPending} />}{tab === 'sources' && <SourcesDesk onMessage={setMessage} />}{tab === 'review' && <ReviewQueue onMessage={setMessage} />}{tab === 'evaluation' && <EvaluationDesk />}{tab === 'students' && <StudentsDesk />}{tab === 'drafts' && <QuestionDraftsDesk />}{tab === 'mapping' && <SearchMappingDesk articles={articles.data?.data ?? []} exams={exams.data?.data ?? []} />}</div></section>;
}

const emptyCatalog = { subject: '', subjectHi: '', topic: '', subjectId: '', examId: '' };
type CatalogState = typeof emptyCatalog;

function Overview({ counts }: { counts?: Counts }) { return <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{[['Articles', counts?.articles], ['Drafts', counts?.draftArticles], ['Review', counts?.reviewArticles], ['Published', counts?.publishedArticles], ['PYQs', counts?.pyqs], ['PYQ review', counts?.reviewPyqs], ['PYQs live', counts?.publishedPyqs]].map(([label, value]) => <div className="card p-4" key={String(label)}><p className="text-sm text-slate-500">{label}</p><p className="mt-1 text-2xl font-bold text-pen">{value ?? '—'}</p></div>)}</div> }
function Catalog({ value, setValue, subjects, exams, onSubject, onTopic, busy }: { value: CatalogState; setValue: React.Dispatch<React.SetStateAction<CatalogState>>; subjects: Subject[]; exams: Examination[]; onSubject: () => void; onTopic: () => void; busy: boolean }) {
  const [errors, setErrors] = React.useState<{ subject?: string; subjectId?: string; topic?: string }>({});
  const submitSubject = (event: React.FormEvent) => { event.preventDefault(); if (!value.subject.trim()) { setErrors({ subject: 'Enter the subject name in English.' }); return; } setErrors({}); onSubject(); };
  const submitTopic = (event: React.FormEvent) => { event.preventDefault(); const next = { subjectId: value.subjectId ? undefined : 'Choose the subject this topic belongs to.', topic: value.topic.trim() ? undefined : 'Enter the topic name.' }; setErrors(next); if (next.subjectId || next.topic) return; onTopic(); };
  return <div className="grid gap-6 md:grid-cols-2">
    <form onSubmit={submitSubject} noValidate className="space-y-3 card p-6"><h2 className="text-2xl">Subjects</h2>
      <Field label="Subject name (English)" error={errors.subject}><input required value={value.subject} onChange={(e) => setValue({ ...value, subject: e.target.value })} className={fieldClass} /></Field>
      <Field label="Subject name (Hindi)" hint="Optional."><input value={value.subjectHi} lang="hi" onChange={(e) => setValue({ ...value, subjectHi: e.target.value })} className={fieldClass} /></Field>
      <Field label="Examination" hint="The exam this subject is part of."><select value={value.examId} onChange={(e) => setValue({ ...value, examId: e.target.value })} className={fieldClass}><option value="">No examination</option>{exams.map((exam) => <option key={exam.id} value={exam.id}>{exam.code}</option>)}</select></Field>
      <button type="submit" disabled={busy} className="btn-primary">Create subject</button>
      <ul className="space-y-2">{subjects.map((subject) => <li className="rounded-xl border border-line p-3" key={subject.id}>{subject.nameEn} <span className="text-sm text-slate-600">({subject.topics.length} topics)</span></li>)}</ul>
    </form>
    <form onSubmit={submitTopic} noValidate className="space-y-3 card p-6"><h2 className="text-2xl">Topics</h2>
      <Field label="Parent subject" error={errors.subjectId}><select required value={value.subjectId} onChange={(e) => setValue({ ...value, subjectId: e.target.value })} className={fieldClass}><option value="">Choose a subject</option>{subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.nameEn}</option>)}</select></Field>
      <Field label="Topic name" error={errors.topic}><input required value={value.topic} onChange={(e) => setValue({ ...value, topic: e.target.value })} className={fieldClass} /></Field>
      <button type="submit" disabled={busy} className="btn-primary">Create topic</button>
    </form>
  </div>;
}
