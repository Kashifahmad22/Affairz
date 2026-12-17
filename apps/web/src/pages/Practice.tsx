import * as React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '../lib/api';
import { PyqAnswer, type AnswerableQuestion } from '../components/PyqAnswer';

type Question = AnswerableQuestion & { paper: { year: number; paperName: string; answerKeyKind?: string } };
const PAGE_SIZE = 20;

export function Practice() {
  const client = useQueryClient();
  const [page, setPage] = React.useState(1);
  const [index, setIndex] = React.useState(0);
  const signedIn = Boolean(localStorage.getItem('affairz_token'));
  const query = useQuery({ queryKey: ['practice', page], queryFn: () => apiRequest<Question[]>(`/practice/questions?page=${page}&pageSize=${PAGE_SIZE}`) });
  const stats = useQuery({ queryKey: ['practice-stats'], queryFn: () => apiRequest<{ total: number; correct: number; accuracy: number }>('/practice/stats'), enabled: signedIn, retry: false });
  const attempts = useQuery({ queryKey: ['practice-attempts'], queryFn: () => apiRequest<{ id: string; isCorrect: boolean; pyqQuestion: { questionEn: string } }[]>('/practice/attempts'), enabled: signedIn, retry: false });
  const questions = query.data?.data ?? [];
  const totalPages = query.data?.meta?.totalPages ?? 1;
  const question = questions[index];
  const done = !query.isLoading && !question;
  const next = () => {
    if (index + 1 < questions.length) setIndex(index + 1);
    else { setIndex(0); setPage(page < totalPages ? page + 1 : 1); }
  };
  const refreshStats = () => { void client.invalidateQueries({ queryKey: ['practice-stats'] }); void client.invalidateQueries({ queryKey: ['practice-attempts'] }); };
  if (query.isLoading) return <p>Loading practice set…</p>;
  if (query.isError) return <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-700">Could not load practice questions. Reload the page to try again.</p>;
  if (done) return <section className="card p-8 text-slate-600">Verified practice questions will appear here.</section>;
  const position = (page - 1) * PAGE_SIZE + index + 1;
  const total = query.data?.meta?.total ?? questions.length;
  const last = position >= total;
  return <section className="mx-auto max-w-3xl space-y-6">
    {stats.data && <div className="grid grid-cols-3 gap-3">{[['Attempted', stats.data.data.total], ['Correct', stats.data.data.correct], ['Accuracy', `${stats.data.data.accuracy}%`]].map(([label, value]) => <div className="card p-4" key={String(label)}><p className="text-sm text-slate-600">{label}</p><p className="mt-1 text-2xl font-bold text-pen">{value}</p></div>)}</div>}
    <p className="text-sm font-semibold text-pen">Practice / {question!.paper.year} · Question {position} of {total}</p>
    <PyqAnswer key={question!.id} question={question!} onAnswered={refreshStats}>
      <button type="button" onClick={next} className="btn-primary w-full sm:w-auto">{last ? 'Start again' : 'Next question'}</button>
    </PyqAnswer>
    {attempts.data && attempts.data.data.length > 0 && <section><h2>Recent attempts</h2><div className="mt-3 space-y-2">{attempts.data.data.slice(0, 5).map((item) => <div className="card p-4" key={item.id}><span className={item.isCorrect ? 'font-semibold text-ok' : 'font-semibold text-bad'}>{item.isCorrect ? '✓ Correct' : '✕ Review'}</span><span className="ml-3 text-slate-700">{item.pyqQuestion.questionEn.replace(/\s+/g, ' ').slice(0, 160)}</span></div>)}</div></section>}
  </section>;
}
