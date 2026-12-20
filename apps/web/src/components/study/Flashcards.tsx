import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { SkeletonList } from '../Skeleton';
import { buildCards, loadMarks, orderDeck, recordStudyDay, saveMarks, type Mark } from '../../lib/study';
import { useArticles } from './useStudyArticles';

export function Flashcards({ subjectId, month }: { subjectId: string; month: string }) {
  const query = useArticles(subjectId, month);
  const [marks, setMarks] = useState(loadMarks);
  const [hideKnown, setHideKnown] = useState(false);
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const cards = useMemo(() => buildCards(query.data ?? []), [query.data]);
  const [deck, setDeck] = useState<typeof cards>([]);
  const [deckKey, setDeckKey] = useState('');
  const key = `${subjectId}|${month}|${hideKnown}|${cards.length}`;
  if (key !== deckKey && cards.length >= 0 && query.data) { setDeckKey(key); setDeck(orderDeck(cards, marks, hideKnown)); setIndex(0); setFlipped(false); }
  const known = cards.filter((card) => marks[card.id] === 'known').length;
  const mark = (value: Mark) => {
    const card = deck[index]; if (!card) return;
    const next = { ...marks, [card.id]: value }; setMarks(next); saveMarks(next); recordStudyDay(); window.dispatchEvent(new Event('affairz-study')); setFlipped(false); setIndex((i) => i + 1);
  };
  if (query.isLoading) return <SkeletonList rows={3} />;
  if (query.isError) return <p role="alert" className="rounded-2xl bg-bad-soft p-4 text-bad">Could not load flashcards. Please try again.</p>;
  if (!cards.length) return <p className="rounded-2xl border border-dashed border-line bg-surface p-8 text-faint">Flashcards appear once current affairs are published.</p>;
  const card = deck[index];
  return <div className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted"><span>{known} of {cards.length} cards known</span><label className="flex min-h-[44px] items-center gap-2"><input className="h-5 w-5" type="checkbox" checked={hideKnown} onChange={(e) => setHideKnown(e.target.checked)} /> Hide cards I know</label></div>
    {!card ? <div className="card p-8 text-center"><p className="text-xl">Deck finished.</p><p className="mt-2 text-muted">{deck.length} cards reviewed this round.</p><button onClick={() => { setDeckKey(''); }} className="btn-primary mt-4">Start again</button></div> : <>
      <p className="text-sm text-faint">Card {index + 1} of {deck.length} · {card.subject}</p>
      <button onClick={() => setFlipped((f) => !f)} aria-label="Flip card" className="card block min-h-[16rem] w-full p-6 text-left transition-colors hover:border-pen md:min-h-[18rem] md:p-10"><p className="text-sm font-semibold text-pen">{flipped ? 'Fact' : 'What do you remember about…'}</p><p className={`mt-4 whitespace-pre-wrap ${flipped ? 'text-xl' : 'text-2xl font-medium'}`}>{flipped ? card.back : card.front}</p>{!flipped && <p className="mt-6 text-sm text-muted">Tap to reveal</p>}</button>
      {flipped ? <div className="flex gap-3"><button onClick={() => mark('again')} className="btn-ghost flex-1">Practise again</button><button onClick={() => mark('known')} className="btn-primary flex-1">I know this</button></div> : null}
      <Link to={`/news/${card.articleId}`} className="inline-block text-sm text-pen underline">Open the full article</Link></>}
  </div>;
}
