import * as React from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { BackButton } from '../components/BackButton';
import { SkeletonList } from '../components/Skeleton';
import { apiRequest } from '../lib/api';
import { useLanguage } from '../lib/useLanguage';
import { isIsoDate, isPaperKey, longDate, paperName, useEdition, type EditionView } from '../lib/editions';

type Structure = { introduction: string; corePoints: string[]; upContextAndData: string; conclusion: string };

/** One paper's brief for one day: must-know snapshot, static and PYQ links, exam traps, Mains practice and quick recall. */
export function DailyEdition() {
  const { paper = '', date = '' } = useParams();
  const { language, t } = useLanguage();
  const valid = isPaperKey(paper) && isIsoDate(date);
  const edition = useEdition(paper, date);
  const back = <BackButton to={valid ? `/news?source=${paper}&month=${date.slice(0, 7)}&date=${date}` : '/news'} where="current affairs" />;
  if (!valid) return <div className="mx-auto max-w-3xl">{back}<p role="alert" className="card p-5">This edition address is not valid.</p></div>;
  if (edition.isLoading) return <div className="mx-auto max-w-3xl">{back}<SkeletonList rows={4} label="Loading the daily brief" /></div>;
  if (edition.isError) return <div className="mx-auto max-w-3xl">{back}<p role="alert" className="card p-5 text-bad">Could not load the daily brief. Please try again.</p></div>;
  if (!edition.data) return <div className="mx-auto max-w-3xl">{back}<p className="card p-5">There is no published brief for {paperName(paper)} on {longDate(date)} yet.</p></div>;
  const data = edition.data;
  return <div className="mx-auto max-w-3xl space-y-8">
    {back}
    {language === 'hi' && <p role="note" className="rounded-xl bg-pen-soft px-4 py-3 text-sm">{t('englishOnlyBrief')}</p>}
    <div lang="en" className="space-y-8">
    <header>
      <h1>{data.paperName}</h1>
      <p className="mt-2 text-lg text-slate-600">{longDate(data.date)}{data.editionLabel ? ` · ${data.editionLabel}` : ''}</p>
      <p className="mt-3 text-sm text-slate-600">Notes in our own words from this day's paper, with practice questions. {data.counts.articles} article{data.counts.articles === 1 ? '' : 's'} · {data.counts.practiceQuestions} practice question{data.counts.practiceQuestions === 1 ? '' : 's'}.</p>
      <nav aria-label="On this page" className="rail mt-4">
        {[['snapshot', 'Must know'], ['static', 'Static links'], ['traps', 'Exam traps'], ['mains', 'Mains practice'], ['recall', 'Quick recall']].map(([id, label]) => <a key={id} href={`#${id}`} className="inline-flex min-h-[44px] items-center whitespace-nowrap rounded-full border border-edge bg-surface px-4 text-sm font-semibold hover:border-pen">{label}</a>)}
      </nav>
    </header>
    <section id="snapshot" aria-labelledby="h-snapshot" className="space-y-3">
      <h2 id="h-snapshot">Must know today</h2>
      <ol className="space-y-3">{data.snapshot.map((item, index) => <li key={item.line} className="card flex gap-3 p-4"><span aria-hidden="true" className="num grid h-8 w-8 flex-none place-items-center rounded-full bg-pen-soft font-bold text-pen">{index + 1}</span><div><span className="inline-block rounded-full bg-mark-soft px-2 py-0.5 text-xs font-semibold">{item.paper}</span><p className="mt-1">{item.line}</p>{item.articleId && <Link to={`/news/${item.articleId}`} className="mt-1 inline-flex min-h-[44px] items-center text-sm font-semibold text-pen">Read the note</Link>}</div></li>)}</ol>
      <Link to={`/news?source=${data.paper}&month=${data.date.slice(0, 7)}&date=${data.date}`} className="btn-ghost">All {data.counts.articles} notes of this edition</Link>
    </section>
    {data.staticLinks.length > 0 && <section id="static" aria-labelledby="h-static" className="space-y-3">
      <h2 id="h-static">Static concepts and PYQ angle</h2>
      <p className="text-sm text-slate-600">Background topics today's news connects to, and how UPPCS tends to ask them. For the actual past questions, open an article and see "Past questions like this".</p>
      {data.staticLinks.map((link) => <div key={link.topic} className="card p-5"><h3>{link.topic}</h3><ul className="mt-2 list-disc space-y-1 pl-5 text-sm">{link.staticConcepts.map((concept) => <li key={concept}>{concept}</li>)}</ul><p className="mt-3 text-sm"><strong>How it can be asked.</strong> {link.pyqAngle}</p>{link.articleId && <Link to={`/news/${link.articleId}`} className="mt-1 inline-flex min-h-[44px] items-center text-sm font-semibold text-pen">Open the related note</Link>}</div>)}
    </section>}
    {data.examTraps.length > 0 && <section id="traps" aria-labelledby="h-traps" className="space-y-3">
      <h2 id="h-traps">Exam traps</h2>
      {data.examTraps.map((trap) => <div key={trap.trap} className="card border-mark p-5"><p><strong>Trap.</strong> {trap.trap}</p><p className="mt-2"><strong>Remember.</strong> {trap.correct}</p></div>)}
    </section>}
    {data.mains.length > 0 && <section id="mains" aria-labelledby="h-mains" className="space-y-3">
      <h2 id="h-mains">Mains answer practice</h2>
      <p className="text-sm text-slate-600">Write your own answer first, then open the model structure.</p>
      {data.mains.map((question) => <MainsQuestion key={question.index} editionId={data.id} question={question} />)}
    </section>}
    {(data.fillBlanks.length > 0 || data.matchPairs.left.length > 0) && <section id="recall" aria-labelledby="h-recall" className="space-y-4">
      <h2 id="h-recall">Quick recall</h2>
      {data.fillBlanks.map((blank, index) => <FillBlank key={blank.index} editionId={data.id} number={index + 1} blank={blank} />)}
      {data.matchPairs.left.length > 0 && <MatchPairs editionId={data.id} pairs={data.matchPairs} />}
    </section>}
    <p className="text-sm text-slate-500">Prepared by us from the {data.paperName} edition of {longDate(data.date)}; the newspaper's text is not reproduced. Questions are practice drafts, not past papers.</p>
    </div>
  </div>;
}

const reveal = <T,>(id: string, body: object) => apiRequest<T>(`/news/editions/${id}/reveal`, { method: 'POST', body: JSON.stringify(body) }).then((response) => response.data);

function MainsQuestion({ editionId, question }: { editionId: string; question: EditionView['mains'][number] }) {
  const show = useMutation({ mutationFn: () => reveal<{ modelStructure: Structure }>(editionId, { part: 'mains', index: question.index }) });
  const model = show.data?.modelStructure;
  return <div className="card space-y-3 p-5">
    <p className="text-xs font-semibold text-pen">{question.paper} · {question.marks} marks · {question.words} words</p>
    <p className="whitespace-pre-wrap font-medium">{question.questionEn}</p>
    {!model && <button type="button" className="btn-ghost" disabled={show.isPending} onClick={() => show.mutate()}>{show.isPending ? 'Opening…' : 'Show model structure'}</button>}
    {show.isError && <p role="alert" className="text-sm text-bad">Could not load the model structure. Please try again.</p>}
    {model && <div role="region" aria-label="Model structure" className="space-y-2 rounded-xl bg-pen-soft p-4 text-sm">
      <p><strong>Introduction.</strong> {model.introduction}</p>
      <div><strong>Core points.</strong><ul className="mt-1 list-disc space-y-1 pl-5">{model.corePoints.map((point) => <li key={point}>{point}</li>)}</ul></div>
      <p><strong>Context and data.</strong> {model.upContextAndData}</p>
      <p><strong>Conclusion.</strong> {model.conclusion}</p>
    </div>}
  </div>;
}

function FillBlank({ editionId, number, blank }: { editionId: string; number: number; blank: EditionView['fillBlanks'][number] }) {
  const show = useMutation({ mutationFn: () => reveal<{ answer: string }>(editionId, { part: 'blank', index: blank.index }) });
  return <div className="card space-y-3 p-5">
    <p className="text-xs font-medium text-slate-500">Fill in the blank {number}</p>
    <p className="font-medium">{blank.statement}</p>
    {show.data ? <p role="status" className="rounded-lg bg-ok-soft p-3 text-sm"><strong>Answer:</strong> {show.data.answer}</p> : <button type="button" className="btn-ghost" disabled={show.isPending} onClick={() => show.mutate()}>{show.isPending ? 'Checking…' : 'Show answer'}</button>}
    {show.isError && <p role="alert" className="text-sm text-bad">Could not load the answer. Please try again.</p>}
  </div>;
}

function MatchPairs({ editionId, pairs }: { editionId: string; pairs: EditionView['matchPairs'] }) {
  const show = useMutation({ mutationFn: () => reveal<{ pairs: { left: string; right: string }[] }>(editionId, { part: 'pairs' }) });
  const letters = 'ABCDEFGH';
  return <div className="card space-y-3 p-5">
    <p className="text-xs font-medium text-slate-500">Match the pairs</p>
    <div className="grid gap-4 sm:grid-cols-2">
      <ol className="space-y-2">{pairs.left.map((item, index) => <li key={item} className="flex gap-2"><span className="num font-bold text-pen">{index + 1}.</span><span>{item}</span></li>)}</ol>
      <ol className="space-y-2">{pairs.right.map((item, index) => <li key={item} className="flex gap-2"><span className="num font-bold text-pen">{letters[index]}.</span><span>{item}</span></li>)}</ol>
    </div>
    {show.data ? <div role="status" className="rounded-lg bg-ok-soft p-3 text-sm"><strong>Answer key</strong><ul className="mt-1 space-y-1">{show.data.pairs.map((pair) => <li key={pair.left}>{pair.left} {'->'} {pair.right}</li>)}</ul></div> : <button type="button" className="btn-ghost" disabled={show.isPending} onClick={() => show.mutate()}>{show.isPending ? 'Checking…' : 'Show answer key'}</button>}
    {show.isError && <p role="alert" className="text-sm text-bad">Could not load the answer key. Please try again.</p>}
  </div>;
}
