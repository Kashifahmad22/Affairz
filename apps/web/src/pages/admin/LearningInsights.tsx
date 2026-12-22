import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { apiRequest } from '../../lib/api';
import { Alert } from '../../ui/Alert';
import { Button } from '../../ui/Button';
import { cohortCells, percentText, type Learning } from './learningModel';
import { shortDay } from './overviewModel';

const th = 'px-3 py-2 text-left text-sm font-semibold text-muted';
const td = 'px-3 py-2 text-sm';
const num = 'px-3 py-2 text-right text-sm tabular-nums';

function How({ text }: { text: string }) {
  return <details className="text-sm"><summary className="min-h-11 cursor-pointer py-2 text-pen">How this is counted</summary><p className="pb-2 text-muted">{text}</p></details>;
}

/** Learning activity across all students for the Overview's chosen period. Groups under five students are shown as "not shown", never as a small number. */
export function LearningInsights({ days }: { days: number }) {
  const query = useQuery({ queryKey: ['admin-learning', days], queryFn: () => apiRequest<Learning>(`/admin/insights/learning?window=${days}`), staleTime: 60_000, retry: 1, placeholderData: keepPreviousData });
  const d = query.data?.data;
  return <section aria-labelledby="learning-h" className="space-y-4">
    <div><h2 id="learning-h" className="text-2xl">Learning activity</h2>
      <p className="text-sm text-muted">What students answered in the last {days} days. A group of fewer than {d?.minGroup ?? 5} students is not shown, so no one can be picked out.</p></div>
    {query.isError && <Alert tone="danger" title="Could not load the learning figures"><Button variant="secondary" onClick={() => void query.refetch()}>Try again</Button></Alert>}
    {!d && !query.isError && <p role="status">Loading the learning figures…</p>}
    {d && <Body d={d} />}
  </section>;
}

function Body({ d }: { d: Learning }) {
  const split = d.modeSplit; const def = d.definitions;
  return <>
    <div className="grid gap-3 lg:grid-cols-2">
      <section aria-labelledby="lr-mode" className="card space-y-2 p-4"><h3 id="lr-mode" className="text-lg">Answers by where they were saved</h3>
        <dl className="space-y-1.5 text-sm">
          {([['Previous-year questions, solve mode', split.pyqSolve], ['Previous-year questions, practice mode', split.pyqPractice], ['Current-affairs practice', split.currentAffairsPractice]] as const).map(([label, value]) => <div key={label} className="flex flex-wrap justify-between gap-x-3"><dt className="text-muted">{label}</dt><dd className="font-semibold tabular-nums">{value}</dd></div>)}
        </dl><How text={def.modeSplit!} /></section>
      <section aria-labelledby="lr-dist" className="card space-y-2 p-4"><h3 id="lr-dist" className="text-lg">Students by questions answered</h3>
        <p className="text-sm text-muted">{d.distribution.studentsAnswering} students answered at least one question.</p>
        <ul className="space-y-1.5 text-sm">{d.distribution.buckets.map((b) => <li key={b.key} className="flex flex-wrap justify-between gap-x-3"><span className="text-muted">{b.label}</span><span className="font-semibold tabular-nums">{b.withheld ? `Fewer than ${d.minGroup}, not shown` : b.students}</span></li>)}</ul>
        <How text={def.distribution!} /></section>
    </div>
    <section aria-labelledby="lr-subj" className="card space-y-2 p-4"><h3 id="lr-subj" className="text-lg">Accuracy by subject</h3>
      {d.subjectAccuracy.length === 0 ? <p className="text-muted">No marked answers in this period.</p> : <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Accuracy by subject table, scrolls sideways on a narrow screen"><table className="w-full min-w-[32rem]">
        <caption className="sr-only">Accuracy by subject for the last {d.windowDays} days</caption>
        <thead><tr className="border-b border-edge"><th scope="col" className={th}>Subject</th><th scope="col" className={`${th} text-right`}>Students</th><th scope="col" className={`${th} text-right`}>Marked answers</th><th scope="col" className={`${th} text-right`}>Right</th></tr></thead>
        <tbody className="divide-y divide-edge">{d.subjectAccuracy.map((s) => <tr key={s.subject}><th scope="row" className={`${td} text-left font-medium`}>{s.subject}</th>
          {s.withheld ? <td colSpan={3} className={`${td} text-right text-muted`}>Fewer than {d.minGroup} students, not shown</td> : <><td className={num}>{s.students}</td><td className={num}>{s.scored}</td><td className={num}>{percentText(s.accuracyPercent)}</td></>}</tr>)}</tbody>
      </table></div>}
      <How text={def.subjectAccuracy!} /></section>
    <section aria-labelledby="lr-coh" className="card space-y-2 p-4"><h3 id="lr-coh" className="text-lg">Students who came back and answered</h3>
      {d.cohorts.length === 0 ? <p className="text-muted">No sign-ups in this period.</p> : <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Sign-up weeks table, scrolls sideways on a narrow screen"><table className="w-full min-w-[32rem]">
        <caption className="sr-only">Sign-up weeks and how many students answered in a later week</caption>
        <thead><tr className="border-b border-edge"><th scope="col" className={th}>Signed up in the week of</th><th scope="col" className={`${th} text-right`}>Students</th><th scope="col" className={`${th} text-right`}>Answered later</th><th scope="col" className={`${th} text-right`}>Share</th></tr></thead>
        <tbody className="divide-y divide-edge">{d.cohorts.map((c) => { const cells = cohortCells(c, d.minGroup); return <tr key={c.weekStart}><th scope="row" className={`${td} text-left font-medium`}>{shortDay(c.weekStart)}</th><td className={num}>{cells.signedUp}</td><td className={num}>{cells.answeredLater}</td><td className={num}>{cells.share}</td></tr>; })}</tbody>
      </table></div>}
      <How text={def.cohorts!} /></section>
  </>;
}
