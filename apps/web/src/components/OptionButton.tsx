/** An answer option drawn like an answer-sheet bubble: the letter sits in a circle that fills when picked and shows right or wrong once checked. */
import { EnglishTag } from '../lib/useLanguage';
export function OptionButton({ label, text, state, disabled, onClick, lang, fellBack }: { label: string; text: string; lang?: 'en' | 'hi'; fellBack?: boolean; state: 'idle' | 'picked' | 'correct' | 'wrong' | 'muted'; disabled?: boolean; onClick: () => void }) {
  const frame = { idle: 'border-line hover:border-pen active:bg-paper', picked: 'border-pen bg-pen-soft', correct: 'border-ok bg-ok-soft', wrong: 'border-bad bg-bad-soft', muted: 'border-line opacity-70' }[state];
  const bubble = { idle: 'border-slate-400 text-slate-600', picked: 'border-pen bg-pen text-on-accent', correct: 'border-ok bg-ok text-on-accent', wrong: 'border-bad bg-bad text-on-accent', muted: 'border-slate-300 text-slate-500' }[state];
  return <button type="button" disabled={disabled} onClick={onClick} className={`flex min-h-[52px] w-full items-start gap-3 rounded-xl border px-3 py-3 text-left transition duration-150 active:scale-[0.99] ${frame} ${state === 'wrong' ? 'animate-shake' : ''}`}>
    <span aria-hidden="true" className={`mt-0.5 grid h-7 w-7 flex-none place-items-center rounded-full border-2 text-sm font-bold transition-colors ${bubble} ${state === 'correct' || state === 'wrong' ? 'animate-pop' : ''}`}>{state === 'correct' ? '✓' : state === 'wrong' ? '✕' : label}</span>
    <span lang={lang} className="pt-0.5"><span className="sr-only" lang="en">Option {label}: </span>{text}{fellBack && lang === 'en' && <EnglishTag />}{state === 'correct' && <span className="sr-only"> (correct answer)</span>}{state === 'wrong' && <span className="sr-only"> (your answer, incorrect)</span>}</span>
  </button>;
}
