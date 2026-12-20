import { useSoundEnabled } from '../lib/sound';

const speaker = (on: boolean) => <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4z" />{on ? <path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" /> : <path d="M16 9.5l5 5M21 9.5l-5 5" />}</svg>;

/** Turns the correct-answer chime on or off. Remembered on this device. */
export function SoundToggle({ showLabel = true }: { showLabel?: boolean }) {
  const [on, toggle] = useSoundEnabled();
  return <button type="button" onClick={toggle} aria-pressed={on} aria-label={showLabel ? `${on ? 'Sound on' : 'Sound off'} for correct answers` : 'Sound for correct answers'} title={on ? 'Sound on' : 'Sound off'} className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-2 rounded-full border px-3 text-sm font-medium transition-colors ${on ? 'border-pen bg-pen-soft text-pen' : 'border-line bg-surface text-muted hover:border-pen'}`}>{speaker(on)}{showLabel && <span>{on ? 'Sound on' : 'Sound off'}</span>}</button>;
}
