import * as React from 'react';
import { sectionDomId } from '../../lib/articleView';
import { addSavedFact, isFactSaved, loadSavedFacts, removeSavedFact, SAVED_FACTS_LIMIT, type SaveResult } from '../../lib/savedFacts';
import { facts as cleanFacts } from '../../lib/study';

const MESSAGES: Record<SaveResult, string> = { saved: 'Added to revision. Find it under Study, Flashcards, Saved facts.', removed: 'Removed from revision.', full: `You can keep up to ${SAVED_FACTS_LIMIT} facts for revision. Remove some first.`, blocked: 'Saving is unavailable in this browser.' };

/** The article's key facts, each with a button to add it to (or remove it from) revision. Saved on this device only. */
export function KeyFacts({ facts, articleId, headline, subject }: { facts: string[]; articleId?: string; headline?: string; subject?: string }) {
  const [saved, setSaved] = React.useState(loadSavedFacts);
  const [message, setMessage] = React.useState<SaveResult | null>(null);
  const list = cleanFacts(facts);
  const toggle = (text: string, index: number) => {
    if (!articleId) return;
    const result = isFactSaved(saved, { articleId, index }) ? removeSavedFact({ articleId, index }) : addSavedFact({ articleId, index, headline: headline ?? '', subject: subject ?? 'General', text });
    setSaved(loadSavedFacts()); setMessage(result);
  };
  return <section id={sectionDomId('facts')} aria-labelledby="facts-heading" className="card scroll-mt-28 p-6"><h2 id="facts-heading" tabIndex={-1} className="text-2xl">Key facts</h2>
    <ul className="mt-4 space-y-3">{facts.map((fact) => { const index = list.indexOf(fact); const on = !!articleId && index >= 0 && isFactSaved(saved, { articleId, index });
      return <li key={fact} className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-3"><span>{fact}</span>{articleId && index >= 0 && <button type="button" aria-pressed={on} aria-label={`Add to revision: ${fact.slice(0, 80)}`} onClick={() => toggle(fact, index)} className={`min-h-[44px] shrink-0 self-start rounded-full border px-3 text-sm ${on ? 'border-pen bg-pen text-on-accent' : 'border-line text-ink'}`}>{on && <span aria-hidden="true">✓ </span>}Add to revision</button>}</li>; })}</ul>
    <p role="status" className={message === 'full' || message === 'blocked' ? 'mt-3 text-sm text-bad' : 'sr-only'}>{message ? MESSAGES[message] : ''}</p>
  </section>;
}
