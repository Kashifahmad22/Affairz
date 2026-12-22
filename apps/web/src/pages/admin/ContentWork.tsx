import { Lines, Tile, statusRows } from './OverviewTiles';
import { metricLabel, questionLabel, type Content } from './contentModel';
import { istTime } from './overviewModel';

/** What waits for an editor, what students saved, and the Evaluation desk's own numbers. */
export function ContentWork({ d }: { d: Content }) {
  const { drafts, topSaved, mappingQuality: q } = d;
  return <>
    <div className="grid gap-3 lg:grid-cols-3">
      <Tile id="c-articles" title="Articles by status" how={d.definitions.funnel!}><Lines rows={statusRows(d.funnel.articles)} /></Tile>
      <Tile id="c-pyqs" title="Previous-year questions by status" how={d.definitions.funnel!}><Lines rows={statusRows(d.funnel.pyqs)} /></Tile>
      <Tile id="c-drafts" title="AI drafts waiting" how={d.definitions.drafts!}>
        <Lines rows={[['Articles still in draft or review', drafts.aiArticles.total], [`Of these, articles added over ${drafts.staleAfterDays} days ago`, drafts.aiArticles.waitingAWhile], ['Practice questions not published', drafts.aiQuestions.total], [`Of these, questions added over ${drafts.staleAfterDays} days ago`, drafts.aiQuestions.waitingAWhile]]} />
      </Tile>
    </div>
    <div className="grid gap-3 lg:grid-cols-2">
      <Tile id="c-saved-articles" title="Articles students saved most" how={d.definitions.topSaved!}>
        {topSaved.articles.length === 0 ? <p className="text-sm text-muted">No saved articles yet.</p> : <ol className="list-decimal space-y-1 pl-5 text-sm">{topSaved.articles.map((a) => <li key={a.headline}>{a.headline} <span className="text-muted">saved {a.saves} {a.saves === 1 ? 'time' : 'times'}</span></li>)}</ol>}
      </Tile>
      <Tile id="c-saved-pyqs" title="Questions students saved most" how={d.definitions.topSaved!}>
        {topSaved.pyqs.length === 0 ? <p className="text-sm text-muted">No saved questions yet.</p> : <ol className="list-decimal space-y-1.5 pl-5 text-sm">{topSaved.pyqs.map((p) => <li key={`${p.year}-${p.paperName}-${p.snippet}`}><span className="font-semibold">{questionLabel(p)}</span> <span className="text-muted">saved {p.saves} {p.saves === 1 ? 'time' : 'times'}</span><br /><span className="text-muted">{p.snippet}</span></li>)}</ol>}
      </Tile>
    </div>
    <Tile id="c-quality" title="Mapping quality, from the Evaluation desk" how={d.definitions.mappingQuality!}>
      {q.latestRuns.length === 0 ? <p className="text-sm text-muted">No evaluation run has been recorded yet.</p> : q.latestRuns.map((run) => <div key={run.kind} className="space-y-1 pb-2">
        <h4 className="text-sm font-semibold">{run.kind === 'LINKING' ? 'Latest linking run' : 'Latest back-test'} <span className="font-normal text-muted">{run.method}, {istTime(run.ranAt)}</span></h4>
        {run.metrics.length === 0 ? <p className="text-sm text-muted">This run recorded no headline numbers.</p> : <Lines rows={run.metrics.map((m) => [metricLabel(m.key), m.value])} />}
      </div>)}
      <h4 className="pt-1 text-sm font-semibold">Editor judgments on article–question links</h4>
      <Lines rows={[['High', q.judgments.high], ['Medium', q.judgments.medium], ['Low', q.judgments.low], ['Not related', q.judgments.notRelated], ['All', q.judgments.total]]} />
    </Tile>
  </>;
}
