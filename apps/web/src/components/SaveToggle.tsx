import * as React from 'react';

/**
 * Save / remove-from-saved button for an article or question. The label keeps the long-standing wording (Save …, then Saved); pressing "Saved"
 * removes the item, which the hidden hint explains. The result is announced, and a failed save or removal shows an alert.
 */
export function SaveToggle({ saved, pending, failed, onToggle, unsavedLabel, className }: { saved: boolean; pending: boolean; failed: boolean; onToggle: () => void; unsavedLabel: string; className: string }) {
  const hint = React.useId();
  const acted = React.useRef(false);
  const [message, setMessage] = React.useState('');
  React.useEffect(() => { if (acted.current && !pending && !failed) { setMessage(saved ? 'Saved to your list.' : 'Removed from your saved list.'); acted.current = false; } }, [saved, pending, failed]);
  return <>
    <button type="button" onClick={() => { acted.current = true; setMessage(''); onToggle(); }} disabled={pending} aria-describedby={saved ? hint : undefined} className={className}>{saved ? 'Saved' : unsavedLabel}</button>
    <span id={hint} className="sr-only">Select to remove it from your saved list.</span>
    <span role="status" className="sr-only">{message}</span>
    {failed && <span role="alert" className="mt-2 block text-sm text-bad">Could not update your saved list. Please try again.</span>}
  </>;
}
