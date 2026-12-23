import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { apiRequest } from '../../lib/api';
import { Alert } from '../../ui/Alert';
import { Button } from '../../ui/Button';
import { DailyBars } from './DailyBars';
import { LearningInsights } from './LearningInsights';
import { freshnessNeedsAttention, freshnessText } from './editionModel';
import { Big, Lines, Tile, statusRows, titleCase } from './OverviewTiles';
import { WINDOWS, ageText, dayOfInstant, istTime, shortDay, type Overview as OverviewData, type WindowDays } from './overviewModel';

/** The admin Overview. Every number comes from the API's aggregate endpoint; anything the app does not record is listed under "Not collected yet". */
export function Overview() {
  const [days, setDays] = useState<WindowDays>(30);
  const query = useQuery({ queryKey: ['admin-overview', days], queryFn: () => apiRequest<OverviewData>(`/admin/insights/overview?window=${days}`), staleTime: 60_000, retry: 1, placeholderData: keepPreviousData });
  const d = query.data?.data;
  return <div className="space-y-6">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div><h2 className="text-2xl">Overview</h2>
        <p className="text-sm text-muted">{d ? `As of ${istTime(d.asOf)}. Days run midnight to midnight, India time; weeks start on Monday.` : 'Loading the latest figures.'}</p></div>
      <fieldset className="flex items-center gap-1 rounded-control border border-edge p-1"><legend className="sr-only">Period for the daily figures</legend>
        {WINDOWS.map((w) => <label key={w} className="relative">
          <input type="radio" name="overview-window" value={w} checked={days === w} onChange={() => setDays(w)} className="peer sr-only" />
          <span className="block min-h-11 cursor-pointer rounded-control px-3 py-2.5 text-sm peer-checked:bg-pen peer-checked:text-on-accent peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-pen">Last {w} days</span>
        </label>)}
      </fieldset>
    </div>
    {query.isError && <Alert tone="danger" title="Could not load the overview"><Button variant="secondary" onClick={() => void query.refetch()}>Try again</Button></Alert>}
    {!d && !query.isError && <p role="status">Loading the overview…</p>}
    {d && <Figures d={d} />}
    <LearningInsights days={days} />
  </div>;
}

function Figures({ d }: { d: OverviewData }) {
  const def = d.definitions;
  const oldest = d.reviewQueue.oldestBatchWithPending;
  return <>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <Tile id="students" title="Student accounts" how={`${def.registeredStudents} ${def.registrations}`}>
        <Big value={d.registrations.totalStudents} unit="accounts" /><Lines rows={[[`Created in the last ${d.windowDays} days`, d.registrations.inWindow]]} />
      </Tile>
      <Tile id="active" title="Students who answered" how={def.answeringActive!}>
        <Lines rows={[['Yesterday', d.answeringActive.yesterday], ['Last 7 days', d.answeringActive.last7Days], ['Last 30 days', d.answeringActive.last30Days]]} />
      </Tile>
      <Tile id="answers" title="Answers saved" how={`${def.answers} ${def.bookmarks}`}>
        <Big value={d.answers.inWindow} unit={`in the last ${d.windowDays} days`} /><Lines rows={[['Items students saved', d.bookmarks.savedInWindow]]} />
      </Tile>
      <Tile id="articles" title="Articles" how={def.articles!}><Lines rows={statusRows(d.pipeline.articles)} /></Tile>
      <Tile id="pyqs" title="Previous-year questions" how={def.pyqs!}><Lines rows={statusRows(d.pipeline.pyqs)} /></Tile>
      <Tile id="queue" title="Waiting for review" how={`${def.reviewQueue} ${def.aiQuestionDrafts}`}>
        <Big value={d.reviewQueue.pendingItems} unit="imported items" />
        <Lines rows={[['AI question drafts', d.pipeline.aiQuestionDrafts]]} />
        <p className="text-sm text-muted">{oldest ? `Oldest batch: ${oldest.fileName ?? 'unnamed file'}, added ${ageText(dayOfInstant(oldest.addedAt), d.today)}.` : 'No import is waiting.'}</p>
      </Tile>
      <Tile id="import" title="Last import" how={def.lastImport!}>
        {d.lastImport ? <><p className="font-semibold">{d.lastImport.fileName ?? 'Unnamed file'}</p><p className="text-sm text-muted">{d.lastImport.itemCount} items, added {istTime(d.lastImport.addedAt)}.</p></> : <p className="text-muted">Nothing has been imported yet.</p>}
      </Tile>
      <Tile id="editions" title="Daily editions" how={def.editions!}>
        {d.editions.length === 0 ? <p className="text-muted">No daily edition has been added yet.</p> : <Lines rows={d.editions.map((e): [string, string] => [e.paper, `${shortDay(e.latestEditionDate)}, ${ageText(e.latestEditionDate, d.today)} · ${titleCase(e.publicationStatus)}`])} />}
        {d.editionFreshness.length > 0 && <ul aria-label="Published for today" className="space-y-1 text-sm">{d.editionFreshness.map((f) => <li key={f.paper} className={freshnessNeedsAttention(f) ? 'text-bad' : 'text-muted'}><span className="font-semibold">{f.paper}:</span> {freshnessText(f)}</li>)}</ul>}
      </Tile>
    </div>
    <div className="grid gap-6 lg:grid-cols-2">
      <section aria-labelledby="ov-chart-reg" className="card space-y-2 p-4"><h3 id="ov-chart-reg" className="text-lg">New student accounts per day</h3>
        <DailyBars title="New student accounts per day" names={['Accounts']} points={d.registrations.daily.map((p) => ({ date: p.date, values: [p.count] }))} /></section>
      <section aria-labelledby="ov-chart-ans" className="card space-y-2 p-4"><h3 id="ov-chart-ans" className="text-lg">Answers saved per day</h3>
        <DailyBars title="Answers saved per day" names={['Previous-year questions', 'Current-affairs practice']} points={d.answers.daily.map((p) => ({ date: p.date, values: [p.pyq, p.currentAffairs] }))} /></section>
    </div>
    <section aria-labelledby="ov-missing" className="card space-y-2 p-4">
      <h3 id="ov-missing" className="text-lg">Not collected yet</h3>
      <p className="text-sm text-muted">The app does not record these today, so no number is shown rather than a guess.</p>
      <ul className="space-y-1.5 text-sm">{d.notCollected.map((n) => <li key={n.key}><span className="font-semibold">{n.label}.</span> <span className="text-muted">{n.needs}</span></li>)}</ul>
    </section>
  </>;
}
