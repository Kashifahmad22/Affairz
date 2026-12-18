import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiRequest } from '../../lib/api';
import { formatMarks, tzOffset } from '../../lib/progress';

type Student = { id: string; name: string; email: string; role: string; createdAt: string; answers: number };
type Tally = { attempted: number; correct: number; wrong: number; skipped: number; unscored: number; points: number; accuracy: number };
type Audit = {
  user: Student;
  summary: { answers: number; counted: number; repeats: number; pyq: Tally; practice: Tally };
  oldProfileShowed: { pyqMarks: number; practicePoints: number };
  byPaper: { paperId: string; paper: string; year: number; scheme: { marksPerQuestion: number; negativeMarks: number } | null; correct: number; wrong: number; skipped: number; unscored: number; workings: string; marks: number }[];
  consistent: boolean;
  attempts: { id: string; at: string; mode: 'PYQ' | 'PRACTICE'; outcome: string; counted: boolean; marks: number; storedPoints: number; storedDiffers: boolean; question: { id: string; number: number | null; year: number; paper: string } }[];
};

/** Admin: look at any student's answers and check their marks by hand. */
export function StudentsDesk() {
  const [q, setQ] = React.useState('');
  const [selected, setSelected] = React.useState('');
  const list = useQuery({ queryKey: ['admin-students', q], queryFn: () => apiRequest<Student[]>(`/admin/students?q=${encodeURIComponent(q)}`) });
  const audit = useQuery({ queryKey: ['admin-audit', selected], queryFn: () => apiRequest<Audit>(`/admin/students/${selected}/audit?tzOffset=${tzOffset()}`), enabled: Boolean(selected) });
  const students = list.data?.data ?? [];
  return <div className="space-y-5">
    <div><h2 className="text-2xl">Students</h2><p className="mt-1 text-slate-600">Pick a student to see every answer, whether it counted, and the working behind their marks.</p></div>
    <div className="grid gap-6 lg:grid-cols-[1fr_2fr]">
      <div className="space-y-3">
        <label className="block"><span className="text-sm font-medium">Find by name or email</span><input type="search" value={q} onChange={(event) => setQ(event.target.value)} className="field field-full mt-1" placeholder="Name or email" /></label>
        {list.isError && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">Could not load students.</p>}
        {list.isSuccess && students.length === 0 && <p className="card p-4">No students match.</p>}
        <ul className="max-h-72 space-y-2 overflow-y-auto pr-1 lg:max-h-[70vh]">{students.map((student) => <li key={student.id}><button type="button" onClick={() => setSelected(student.id)} aria-pressed={selected === student.id} className={`block min-h-[44px] w-full rounded-xl border p-3 text-left ${selected === student.id ? 'border-pen bg-surface' : 'border-line bg-surface/60'}`}><span className="block font-medium">{student.name}</span><span className="block break-all text-sm text-slate-600">{student.email}</span><span className="text-sm text-slate-600">{student.answers} answers{student.role === 'ADMIN' ? ' · admin' : ''}</span></button></li>)}</ul>
      </div>
      <div>{audit.isLoading && <p>Loading…</p>}{audit.isError && <p role="alert" className="rounded-xl bg-red-50 p-3 text-red-700">Could not load this student.</p>}{audit.data && <AuditView audit={audit.data.data} />}</div>
    </div>
  </div>;
}

function Tile({ label, value, tone }: { label: string; value: React.ReactNode; tone?: string }) {
  return <div className="rounded-xl border border-line bg-surface p-3"><p className="text-sm text-slate-600">{label}</p><p className={`font-display text-2xl font-bold ${tone ?? ''}`}>{value}</p></div>;
}

function AuditView({ audit }: { audit: Audit }) {
  const [onlyRepeats, setOnlyRepeats] = React.useState(false);
  const { summary } = audit;
  const rows = onlyRepeats ? audit.attempts.filter((row) => !row.counted || row.storedDiffers) : audit.attempts;
  return <div className="space-y-5">
    <div><h3 className="text-xl">{audit.user.name}</h3><p className="break-all text-slate-600">{audit.user.email}</p></div>
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
      <Tile label="PYQ marks (now)" value={formatMarks(summary.pyq.points)} tone="text-pen" />
      <Tile label="Practice points (now)" value={summary.practice.points} tone="text-pen" />
      <Tile label="Answers saved" value={summary.answers} />
      <Tile label="Repeats, not counted" value={summary.repeats} />
    </div>
    <p className={`rounded-xl p-3 text-sm ${audit.consistent ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-700'}`}>{audit.consistent ? 'The paper-by-paper working adds up to the profile marks.' : 'The paper-by-paper working does not match the profile marks. Do not trust this profile until it is checked.'} Before the fix this profile added every answer and would have shown {formatMarks(audit.oldProfileShowed.pyqMarks)} PYQ marks and {audit.oldProfileShowed.practicePoints} practice points.</p>
    <section className="card p-4"><h4 className="text-lg">Working by paper (PYQ mode)</h4>{audit.byPaper.length === 0 ? <p className="mt-2 text-slate-600">No PYQ-mode answers.</p> : <ul className="mt-2 divide-y divide-line">{audit.byPaper.map((paper) => <li key={paper.paperId} className="py-2"><p className="font-medium">{paper.year} {paper.paper}</p><p className="text-sm text-slate-600">{paper.workings} = <strong className="text-ink">{formatMarks(paper.marks)}</strong>{paper.skipped ? ` · ${paper.skipped} skipped` : ''}{paper.unscored ? ` · ${paper.unscored} with no answer key` : ''}</p></li>)}</ul>}</section>
    <section className="card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2"><h4 className="text-lg">Every answer</h4><label className="flex min-h-[44px] items-center gap-2 text-sm"><input type="checkbox" checked={onlyRepeats} onChange={(event) => setOnlyRepeats(event.target.checked)} /> Only repeats and changed marks</label></div>
      <ul className="mt-2 divide-y divide-line">{rows.map((row) => <li key={row.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2 text-sm"><span><strong>{row.question.year} {row.question.paper}{row.question.number ? ` · Q${row.question.number}` : ''}</strong> · {row.mode === 'PYQ' ? 'PYQ mode' : 'Practice'} · {row.outcome} · {new Date(row.at).toLocaleString()}</span><span className={row.counted ? '' : 'text-slate-600'}>{row.counted ? (row.mode === 'PYQ' ? `${formatMarks(row.marks)} marks` : `${row.marks} point${row.marks === 1 ? '' : 's'}`) : 'repeat, no marks'}{row.storedDiffers ? ` (saved as ${row.storedPoints})` : ''}</span></li>)}</ul>
      {rows.length === 0 && <p className="mt-2 text-slate-600">Nothing to show.</p>}
      {audit.attempts.length >= 500 && <p className="mt-2 text-sm text-slate-600">Showing the latest 500 answers. The totals above include all of them.</p>}
    </section>
  </div>;
}
