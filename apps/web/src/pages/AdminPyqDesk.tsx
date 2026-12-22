import * as React from 'react';
import { useMutation, useQuery } from '@tanstack/react-query'; import { apiRequest } from '../lib/api'; import { Field, fieldClass } from '../components/Field';
type Exam = { id: string; code: string }; type Pyq = { id: string; questionEn: string; questionHi?: string; explanationEn?: string; explanationHi?: string; format: string; marks?: number | null; wordLimit?: number | null; originalLanguage: string; structuredData?: unknown; questionNumber?: number; sourceDocument?: string; options: { id: string; label: string; textEn: string; textHi?: string }[]; correctOptionId?: string; paper: { year: number; paperName: string; examinationId: string; marksPerQuestion?: number | null; negativeMarks?: number | null; markingNote?: string | null } };
const blank = { examinationId: '', year: '', paperName: '', questionNumber: '', questionEn: '', questionHi: '', originalLanguage: 'EN', format: 'SINGLE_CORRECT', explanationEn: '', explanationHi: '', sourceDocument: '', structuredData: '', options: 'A|\nB|', correctLabel: 'A', marks: '', wordLimit: '', paperMarks: '', paperNegative: '', paperNote: '' };
type SchemeKeys = 'paperMarks' | 'paperNegative' | 'paperNote'; type ValidatedForm = Omit<typeof blank, SchemeKeys> & Partial<Pick<typeof blank, SchemeKeys>>;
type FormErrors = Partial<Record<'examinationId' | 'year' | 'paperName' | 'questionEn' | 'options' | 'correctLabel' | 'structuredData' | 'marks' | 'wordLimit' | 'paperMarks' | 'paperNegative', string>>;
const parseOptions = (text: string) => text.split('\n').filter((line) => line.trim()).map((line) => { const [label, ...rest] = line.split('|'); return { label: label.trim(), textEn: rest.length ? rest.join('|').trim() : label.trim() }; });
/** Plain-language checks run on submit, before anything is sent. Exported for tests. */
export function validatePyqForm(form: ValidatedForm): FormErrors {
  const errors: FormErrors = {};
  if (!form.examinationId) errors.examinationId = 'Choose the examination.';
  if (!/^\d{4}$/.test(form.year.trim())) errors.year = 'Enter the exam year as four digits, for example 2023.';
  if (!form.paperName.trim()) errors.paperName = 'Enter the paper name, for example "General Studies I".';
  if (!form.questionEn.trim()) errors.questionEn = 'Enter the question text.';
  if (form.structuredData.trim()) { try { JSON.parse(form.structuredData); } catch { errors.structuredData = 'This is not valid JSON. Fix it or leave it empty.'; } }
  if (form.format === 'DESCRIPTIVE') {
    if (!(Number(form.marks) >= 1)) errors.marks = 'Enter the marks (1 or more).';
    if (!(Number(form.wordLimit) >= 1)) errors.wordLimit = 'Enter the word limit (1 or more).';
  } else {
    const options = parseOptions(form.options);
    if (options.length < 2 || options.some((option) => !option.label)) errors.options = 'Enter at least two options, one per line, as label|text (for example A|Lucknow).';
    else if (!options.some((option) => option.label === form.correctLabel.trim())) errors.correctLabel = 'The correct label must match one of the option labels above.';
    const marks = (form.paperMarks ?? '').trim(); const negative = (form.paperNegative ?? '').trim();
    if (marks && !(Number(marks) > 0)) errors.paperMarks = 'Marks per question must be a number greater than 0, or leave it empty.';
    if (negative && !(Number(negative) >= 0)) errors.paperNegative = 'Negative marks must be 0 or more.';
    else if (negative && !marks) errors.paperNegative = 'Enter marks per question too, or clear negative marks.';
    else if (negative && marks && Number(negative) > Number(marks)) errors.paperNegative = 'Negative marks cannot be more than marks per question.';
  }
  return errors;
}
/** The paper-level marking scheme part of the request body. Empty means "unknown": the API then stores no scheme. */
export function schemeBody(form: typeof blank, changeScheme: boolean) {
  if (form.format === 'DESCRIPTIVE' || !form.paperMarks.trim()) return {};
  return { marksPerQuestion: Number(form.paperMarks), negativeMarks: Number(form.paperNegative || 0), markingNote: form.paperNote.trim() || null, changeScheme };
}
const fmt = (value: number) => String(Math.round(value * 100) / 100);
export function AdminPyqDesk({ exams, onMessage }: { exams: Exam[]; onMessage: (message: string) => void }) {
  const [form, setForm] = React.useState(blank); const [editingId, setEditingId] = React.useState<string>(); const [errors, setErrors] = React.useState<FormErrors>({}); const [changeScheme, setChangeScheme] = React.useState(false);
  const pyqs = useQuery({ queryKey: ['admin-pyq-desk'], queryFn: () => apiRequest<Pyq[]>('/admin/pyqs') });
  const save = useMutation({ mutationFn: () => apiRequest(`/admin/pyqs${editingId ? `/${editingId}` : ''}`, { method: editingId ? 'PATCH' : 'POST', body: JSON.stringify({ ...form, year: Number(form.year), questionNumber: form.questionNumber ? Number(form.questionNumber) : null, marks: form.format === 'DESCRIPTIVE' && form.marks ? Number(form.marks) : null, wordLimit: form.format === 'DESCRIPTIVE' && form.wordLimit ? Number(form.wordLimit) : null, structuredData: form.structuredData ? JSON.parse(form.structuredData) : null, options: form.format === 'DESCRIPTIVE' ? [] : parseOptions(form.options), ...schemeBody(form, changeScheme) }) }), onSuccess: () => { onMessage('PYQ saved.'); setEditingId(undefined); setForm(blank); setErrors({}); setChangeScheme(false); pyqs.refetch(); }, onError: (error) => onMessage(error.message) });
  const action = useMutation({ mutationFn: ({ id, type }: { id: string; type: string }) => apiRequest(`/admin/pyqs/${id}/${type}`, { method: 'POST' }), onSuccess: () => { onMessage('PYQ status updated.'); pyqs.refetch(); }, onError: (error) => onMessage(error.message) });
  const update = (key: keyof typeof blank) => (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setForm({ ...form, [key]: event.target.value });
  const load = (item: Pyq) => { setChangeScheme(false); const correct = item.options.find((option) => option.id === item.correctOptionId)?.label ?? ''; setEditingId(item.id); setErrors({}); setForm({ ...blank, examinationId: item.paper.examinationId, year: String(item.paper.year), paperName: item.paper.paperName, questionNumber: item.questionNumber ? String(item.questionNumber) : '', questionEn: item.questionEn, questionHi: item.questionHi ?? '', originalLanguage: item.originalLanguage, format: item.format, explanationEn: item.explanationEn ?? '', explanationHi: item.explanationHi ?? '', sourceDocument: item.sourceDocument ?? '', structuredData: item.structuredData ? JSON.stringify(item.structuredData) : '', options: item.options.map((option) => `${option.label}|${option.textEn}`).join('\n'), correctLabel: correct, marks: item.marks ? String(item.marks) : '', wordLimit: item.wordLimit ? String(item.wordLimit) : '', paperMarks: '', paperNegative: '', paperNote: '' }); };
  const submit = (event: React.FormEvent) => { event.preventDefault(); const found = validatePyqForm(form); setErrors(found); if (Object.keys(found).length) { onMessage('Fix the highlighted fields, then save again.'); return; } save.mutate(); };
  const descriptive = form.format === 'DESCRIPTIVE';
  const existingScheme = pyqs.data?.data.find((item) => item.paper.examinationId === form.examinationId && String(item.paper.year) === form.year.trim() && item.paper.paperName === form.paperName.trim() && item.paper.marksPerQuestion)?.paper;
  return <div className="grid gap-8 lg:grid-cols-[1fr_1.1fr] lg:items-start">
    <form onSubmit={submit} noValidate className="grid gap-4 card p-6"><h2 className="text-2xl">{editingId ? 'Edit PYQ' : 'Create PYQ'}</h2>
      <Field label="Question format"><select value={form.format} onChange={update('format')} className={fieldClass}><option value="SINGLE_CORRECT">Single correct</option><option value="MULTIPLE_STATEMENTS">Multiple statements</option><option value="ASSERTION_REASON">Assertion and reason</option><option value="MATCH_FOLLOWING">Match the following</option><option value="CHRONOLOGY">Chronology</option><option value="DESCRIPTIVE">Descriptive (Mains)</option></select></Field>
      <Field label="Examination" error={errors.examinationId}><select required value={form.examinationId} onChange={update('examinationId')} className={fieldClass}><option value="">Choose an examination</option>{exams.map((exam) => <option key={exam.id} value={exam.id}>{exam.code}</option>)}</select></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Year" error={errors.year}><input required inputMode="numeric" value={form.year} onChange={update('year')} className={fieldClass} /></Field>
        <Field label="Question number" hint="Optional."><input inputMode="numeric" value={form.questionNumber} onChange={update('questionNumber')} className={fieldClass} /></Field>
      </div>
      <Field label="Paper name" error={errors.paperName}><input required value={form.paperName} onChange={update('paperName')} className={fieldClass} /></Field>
      <Field label="Source document" hint="Optional. Where this question was taken from."><input value={form.sourceDocument} onChange={update('sourceDocument')} className={fieldClass} /></Field>
      <Field label="Question (English or original)" error={errors.questionEn}><textarea required value={form.questionEn} onChange={update('questionEn')} rows={4} className={fieldClass} /></Field>
      <Field label="Question (Hindi translation)" hint="Optional."><textarea lang="hi" value={form.questionHi} onChange={update('questionHi')} rows={3} className={fieldClass} /></Field>
      <Field label="Explanation" hint="Verified explanation shown after the student answers."><textarea value={form.explanationEn} onChange={update('explanationEn')} rows={3} className={fieldClass} /></Field>
      <Field label="Structured data (JSON)" hint="Optional. Used by match-the-following and similar formats." error={errors.structuredData}><textarea value={form.structuredData} onChange={update('structuredData')} rows={2} className={`${fieldClass} font-mono`} /></Field>
      {descriptive ? <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Marks" error={errors.marks}><input type="number" min="1" required value={form.marks} onChange={update('marks')} className={fieldClass} /></Field>
        <Field label="Word limit" error={errors.wordLimit}><input type="number" min="1" required value={form.wordLimit} onChange={update('wordLimit')} className={fieldClass} /></Field>
      </div> : <>
        <Field label="Options" hint="One option per line, written as label|text, for example A|Lucknow." error={errors.options}><textarea required value={form.options} onChange={update('options')} rows={4} className={`${fieldClass} font-mono`} /></Field>
        <Field label="Correct option label" hint="Must match one of the labels above." error={errors.correctLabel}><input value={form.correctLabel} onChange={update('correctLabel')} className={fieldClass} /></Field>
        <fieldset className="grid gap-4 rounded-xl border p-4"><legend className="px-1 text-sm font-semibold text-ink">Marking scheme for this paper</legend>
          <p className="text-sm text-muted">Leave empty if unknown: students then get 1 point per right answer and nothing is deducted. Each examination marks differently, so enter the scheme printed on this paper.</p>
          {existingScheme?.marksPerQuestion ? <div className="rounded-xl bg-paper p-3 text-sm" role="status"><p>This paper already has a scheme: {fmt(existingScheme.marksPerQuestion)} marks per question, {fmt(existingScheme.negativeMarks ?? 0)} deducted for a wrong answer.{existingScheme.markingNote ? ` ${existingScheme.markingNote}` : ''}</p><Field inline label="Change scheme (replace the one above)"><input type="checkbox" checked={changeScheme} onChange={(event) => setChangeScheme(event.target.checked)} /></Field></div> : null}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Marks per question" hint="For example 2." error={errors.paperMarks}><input type="number" min="0" step="any" inputMode="decimal" value={form.paperMarks} onChange={update('paperMarks')} disabled={!!existingScheme?.marksPerQuestion && !changeScheme} className={fieldClass} /></Field>
            <Field label="Negative marks for a wrong answer" hint="0 if there is no penalty." error={errors.paperNegative}><input type="number" min="0" step="any" inputMode="decimal" value={form.paperNegative} onChange={update('paperNegative')} disabled={!!existingScheme?.marksPerQuestion && !changeScheme} className={fieldClass} /></Field>
          </div>
          <Field label="Marking note" hint="Optional. Shown to students with the paper."><input value={form.paperNote} onChange={update('paperNote')} disabled={!!existingScheme?.marksPerQuestion && !changeScheme} className={fieldClass} /></Field>
        </fieldset>
      </>}
      <div className="rounded-xl bg-paper p-4"><p className="text-sm text-muted">Student preview</p><p className="mt-2">{form.questionEn || 'Question preview'}</p>{descriptive ? <p className="mt-2 text-sm">{['Mains', form.marks ? `${form.marks} marks` : '', form.wordLimit ? `${form.wordLimit} words` : ''].filter(Boolean).join(' · ')}</p> : <p className="mt-2 whitespace-pre-wrap text-sm">{form.options}</p>}</div>
      <div className="flex flex-wrap gap-2"><button type="submit" disabled={save.isPending} className="btn-primary">{save.isPending ? 'Saving…' : 'Save PYQ'}</button>{editingId && <button type="button" onClick={() => { setEditingId(undefined); setForm(blank); setErrors({}); }} className="btn-ghost">Cancel</button>}</div>
    </form>
    <section><h2 className="mb-3 text-2xl">Existing PYQs</h2>{pyqs.isError && <p role="alert" className="mb-3 text-sm text-bad">Could not load PYQs.</p>}<div className="space-y-3">{pyqs.data?.data.map((item) => <div className="card p-5" key={item.id}><p className="text-sm text-pen">{item.paper.year} · {item.format}</p><p className="mt-1">{item.questionEn}</p><div className="mt-3 flex flex-wrap gap-2"><button type="button" onClick={() => load(item)} className="btn-ghost min-h-[40px] px-4 text-sm">Edit / preview</button><button type="button" onClick={() => action.mutate({ id: item.id, type: 'publish' })} className="btn-ghost min-h-[40px] border-pen px-4 text-sm text-pen">Verify & publish</button></div></div>)}{pyqs.data && !pyqs.data.data.length && <p className="text-sm text-muted">No PYQs yet.</p>}</div></section>
  </div>;
}
