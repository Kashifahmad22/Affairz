import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { SkeletonList } from '../Skeleton';
import { buildCards, loadMarks, orderDeck, recordStudyDay, saveMarks, type Card, type Mark } from '../../lib/study';
import { loadSavedFacts, removeSavedFact, savedFactCards, type SavedCard } from '../../lib/savedFacts';
import { useArticles } from './useStudyArticles';

export function Flashcards({ subjectId, month }: { subjectId: string; month: string }) {
  const query = useArticles(subjectId, month);
  const [scope, setScope] = useState<'all' | 'saved'>('all');
  const [saved, setSaved] = useState(loadSavedFacts);
  const [removeFailed, setRemoveFailed] = useState(false);
  const savedMode = scope === 'saved';
  const [marks, setMarks] = useState(loadMarks);
  const [hideKnown, setHideKnown] = useState(false);
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [announce, setAnnounce] = useState('');
  useEffect(() => { if (!announce) return; const t = window.setTimeout(() => setAnnounce(''), 1500); return () => window.clearTimeout(t); }, [announce]);
  const cards = useMemo<(Card | SavedCard)[]>(() => (savedMode ? savedFactCards(saved, query.data) : buildCards(query.data ?? [])), [savedMode, saved, query.data]);
  const [deck, setDeck] = useState<typeof cards>([]);
  const [deckKey, setDeckKey] = useState('');
  const key = `${scope}|${savedMode ? '' : `${subjectId}|${month}`}|${hideKnown}|${cards.length}`;
  if (key !== deckKey && cards.length >= 0 && (savedMode || query.data)) { setDeckKey(key); setDeck(orderDeck(cards, marks, hideKnown)); setIndex(0); setFlipped(false); }
  const known = cards.filter((card) => marks[card.id] === 'known').length;
  const mark = (value: Mark) => {
    const card = deck[index]; if (!card) return;
    const next = { ...marks, [card.id]: value }; setMarks(next); saveMarks(next); recordStudyDay(); window.dispatchEvent(new Event('affairz-study')); setFlipped(false); setIndex((i) => i + 1);
  };
  const picker = <div role="group" aria-label="Which facts" className="flex gap-2">{([['all', 'All facts'], ['saved', `Saved facts (${saved.length})`]] as const).map(([value, label]) => <button key={value} type="button" aria-pressed={scope === value} onClick={() => { setScope(value); setSaved(loadSavedFacts()); setRemoveFailed(false); }} className={`min-h-[44px] rounded-full border px-4 text-sm ${scope === value ? 'border-pen bg-pen text-on-accent' : 'border-line bg-surface text-ink'}`}>{label}</button>)}</div>;
  if (!savedMode && query.isLoading) return <div className="space-y-4">{picker}<SkeletonList rows={3} /></div>;
  if (!savedMode && query.isError) return <div className="space-y-4">{picker}<p role="alert" className="rounded-2xl bg-bad-soft p-4 text-bad">Could not load flashcards. Please try again.</p></div>;
  if (!cards.length) return <div className="space-y-4">{picker}<p className="rounded-2xl border border-dashed border-line bg-surface p-8 text-faint">{savedMode ? "No saved facts yet. Use Add to revision on an article's key facts." : 'Flashcards appear once current affairs are published.'}</p></div>;
  const card = deck[index];
  return <div className="space-y-4">
    {picker}
    {savedMode && <p className="text-sm text-muted">Saved facts are kept on this device. The subject and month filters do not apply here.</p>}
    <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted"><span>{known} of {cards.length} cards known</span><label className="flex min-h-[44px] items-center gap-2"><input className="h-5 w-5" type="checkbox" checked={hideKnown} onChange={(e) => setHideKnown(e.target.checked)} /> Hide cards I know</label></div>
    {!card ? <div className="card p-8 text-center"><p className="text-xl">Deck finished.</p><p className="mt-2 text-muted">{deck.length} cards reviewed this round.</p><button onClick={() => { setDeckKey(''); }} className="btn-primary mt-4">Start again</button></div> : <>
      <p className="text-sm text-faint">Card {index + 1} of {deck.length} · {card.subject}</p>
      <button onClick={() => { setAnnounce(flipped ? 'Question shown.' : 'Fact shown.'); setFlipped((f) => !f); }} className="card block min-h-[16rem] w-full p-6 text-left transition-colors hover:border-pen md:min-h-[18rem] md:p-10"><p className="text-sm font-semibold text-pen">{flipped ? 'Fact' : 'What do you remember about…'}</p><p className={`mt-4 whitespace-pre-wrap ${flipped ? 'text-xl' : 'text-2xl font-medium'}`}>{flipped ? card.back : card.front}</p>{!flipped && <p className="mt-6 text-sm text-muted">Tap to reveal</p>}</button>
      <p role="status" className="sr-only">{announce}</p>
      {flipped ? <div className="flex gap-3"><button onClick={() => mark('again')} className="btn-ghost flex-1">Practise again</button><button onClick={() => mark('known')} className="btn-primary flex-1">I know this</button></div> : null}
      {'changed' in card && card.changed && <p role="note" className="rounded-2xl bg-pen-soft p-3 text-sm">This is the fact as you saved it. The article's fact has changed since, so open the article to see the latest.</p>}
      {savedMode && 'index' in card && <><button type="button" onClick={() => { const result = removeSavedFact({ articleId: card.articleId, index: card.index }); setRemoveFailed(result === 'blocked'); setSaved(loadSavedFacts()); }} className="btn-ghost min-h-[44px]">Remove from saved facts</button>{removeFailed && <p role="alert" className="text-sm text-bad">Saving is unavailable in this browser.</p>}</>}
      <Link to={`/news/${card.articleId}`} className="inline-block text-sm text-pen underline">Open the full article</Link></>}
  </div>;
}
