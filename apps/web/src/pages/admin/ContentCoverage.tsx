import { Big, Lines, Tile } from './OverviewTiles';
import { ofText, type Content } from './contentModel';

const th = 'px-3 py-2 text-left text-sm font-semibold text-muted';
const td = 'px-3 py-2 text-sm';
const num = 'px-3 py-2 text-right text-sm tabular-nums';

/** What students can see, by subject, and how well articles and questions are linked. Low numbers mean little published, not a weak subject. */
export function ContentCoverage({ d }: { d: Content }) {
  const { mapping, sourceMix } = d;
  return <>
    <section aria-labelledby="ct-coverage" className="card space-y-2 p-4"><h3 id="ct-coverage" className="text-lg">What students can see, by subject</h3>
      {d.coverage.length === 0 ? <p className="text-muted">No subjects yet.</p> : <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Content by subject table, scrolls sideways on a narrow screen">
        <table className="w-full min-w-[40rem]">
          <caption className="sr-only">Published questions and articles by subject</caption>
          <thead><tr className="border-b border-edge"><th scope="col" className={th}>Subject</th><th scope="col" className={`${th} text-right`}>Previous-year questions</th><th scope="col" className={`${th} text-right`}>Practice questions</th><th scope="col" className={`${th} text-right`}>Articles</th><th scope="col" className={`${th} text-right`}>Topics</th><th scope="col" className={`${th} text-right`}>Topics with no question</th></tr></thead>
          <tbody className="divide-y divide-edge">{d.coverage.map((r) => <tr key={r.subject}><th scope="row" className={`${td} text-left font-medium`}>{r.subject}</th>
            <td className={num}>{r.livePyqs}</td><td className={num}>{r.livePracticeQuestions}</td><td className={num}>{r.liveArticles}</td><td className={num}>{r.topics}</td><td className={num}>{r.topicsWithoutPyq}</td></tr>)}</tbody>
        </table></div>}
      <details className="text-sm"><summary className="min-h-11 cursor-pointer py-2 text-pen">How this is counted</summary><p className="pb-2 text-muted">{d.definitions.coverage}</p></details>
    </section>
    <div className="grid gap-3 lg:grid-cols-2">
      <Tile id="c-links" title="Articles and questions with no link" how={d.definitions.mapping!}>
        <Lines rows={[['Live articles with no linked question', ofText(mapping.articlesWithoutLink, mapping.liveArticles)], ['Live questions with no linked article', ofText(mapping.pyqsWithoutLink, mapping.livePyqs)]]} />
      </Tile>
      <Tile id="c-mix" title="Where live articles come from" how={d.definitions.sourceMix!}>
        <Big value={sourceMix.aiDrafted} unit={`of ${sourceMix.liveArticles} drafted with AI help`} />
        <h4 className="pt-2 text-sm font-semibold text-muted">By source</h4>
        <Lines rows={sourceMix.bySource.map((r) => [r.name, r.n])} />
        <h4 className="pt-2 text-sm font-semibold text-muted">By kind of piece</h4>
        <Lines rows={sourceMix.byKind.map((r) => [r.name.charAt(0) + r.name.slice(1).toLowerCase(), r.n])} />
      </Tile>
    </div>
  </>;
}
