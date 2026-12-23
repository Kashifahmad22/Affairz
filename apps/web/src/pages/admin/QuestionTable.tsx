import { MIN_SCORED, MIN_STUDENTS, rowName, type QuestionRow } from './questionsModel';

const th = 'px-3 py-2 text-left text-sm font-semibold text-muted';
const td = 'px-3 py-2 align-top text-sm';
const num = 'px-3 py-2 align-top text-right text-sm tabular-nums';

function Name({ row }: { row: QuestionRow }) {
  return <><span className="font-medium">{rowName(row)}</span>{row.subject ? <span className="text-muted"> ({row.subject})</span> : null}<br /><span className="text-muted">{row.snippet}</span></>;
}

/** Rows for most missed, worth checking and most answered. A question with too few answers shows no rate, only what is safe to show. */
export function RatedTable({ rows, label }: { rows: QuestionRow[]; label: string }) {
  return <div role="region" aria-label={`${label}, scrolls sideways on a narrow screen`} tabIndex={0} className="card overflow-x-auto">
    <table aria-label={label} className="w-full min-w-[46rem]">
      <thead><tr><th scope="col" className={th}>Question</th><th scope="col" className={`${th} text-right`}>Students</th><th scope="col" className={`${th} text-right`}>Answers saved</th><th scope="col" className={`${th} text-right`}>Right</th><th scope="col" className={`${th} text-right`}>Wrong</th><th scope="col" className={`${th} text-right`}>Skipped</th><th scope="col" className={`${th} text-right`}>Right share</th><th scope="col" className={th}>Note</th></tr></thead>
      <tbody className="divide-y divide-edge">{rows.map((r) => <tr key={r.id}>
        <th scope="row" className={`${td} text-left font-normal`}><Name row={r} /></th>
        <td className={num}>{r.students}</td><td className={num}>{r.answersSaved}</td>
        {r.sample === 'too_few'
          ? <td colSpan={4} className={`${td} text-muted`}>Too few answers: a rate needs {MIN_SCORED} marked answers from {MIN_STUDENTS} students.</td>
          : <><td className={num}>{r.right}</td><td className={num}>{r.wrong}</td><td className={num}>{r.skipped}</td><td className={num}>{r.accuracyPercent}%</td>
            <td className={td}>{r.worthChecking ? <><span className="font-semibold">Worth checking.</span>{r.mostChosenWrong ? <span className="text-muted"> Most chosen wrong answer: {r.mostChosenWrong.label}, {r.mostChosenWrong.sharePercent}% of the wrong answers.</span> : null}</> : <span className="text-muted">None</span>}</td></>}
      </tr>)}</tbody>
    </table>
  </div>;
}

/** Rows for questions no student has answered. */
export function NeverTable({ rows }: { rows: QuestionRow[] }) {
  return <div role="region" aria-label="Questions no student has answered, scrolls sideways on a narrow screen" tabIndex={0} className="card overflow-x-auto">
    <table aria-label="Questions no student has answered" className="w-full min-w-[28rem]">
      <thead><tr><th scope="col" className={th}>Question</th></tr></thead>
      <tbody className="divide-y divide-edge">{rows.map((r) => <tr key={r.id}><th scope="row" className={`${td} text-left font-normal`}><Name row={r} /></th></tr>)}</tbody>
    </table>
  </div>;
}
