import { useSyncExternalStore } from 'react';

/** Quiet success chime for right answers. Synthesised with Web Audio: no files, no dependencies. */
export const SOUND_KEY = 'affairz_sound';
const listeners = new Set<() => void>();

/** Sound is on unless the student explicitly turned it off. */
export function parseSoundPreference(value: unknown): boolean {
  return !(value === 'off' || value === 'false' || value === '0');
}

export function readSoundPreference(): boolean {
  try { return parseSoundPreference(localStorage.getItem(SOUND_KEY)); } catch { return true; }
}

export function setSoundPreference(on: boolean) {
  try { localStorage.setItem(SOUND_KEY, on ? 'on' : 'off'); } catch { /* private mode: applies for this visit only */ memory = on; }
  listeners.forEach((l) => l());
}
let memory: boolean | null = null;
const current = () => (memory !== null ? memory : readSoundPreference());

export type Note = { frequency: number; start: number; duration: number; gain: number; type: OscillatorType };

/** Three quick rising notes (C5, E5, G5), about 300 ms in all, at a low volume. Times are seconds from "now". */
export function chimeSchedule(peak = 0.1): Note[] {
  const g = Math.min(0.12, Math.max(0.08, peak));
  return [
    { frequency: 523.25, start: 0, duration: 0.14, gain: g * 0.85, type: 'sine' },
    { frequency: 659.25, start: 0.08, duration: 0.14, gain: g * 0.95, type: 'sine' },
    { frequency: 783.99, start: 0.16, duration: 0.14, gain: g, type: 'triangle' },
  ];
}

type AudioCtor = typeof AudioContext;
let ctx: AudioContext | null = null;

function getContext(): AudioContext | null {
  try {
    if (ctx) return ctx;
    const Ctor: AudioCtor | undefined = typeof window === 'undefined' ? undefined : window.AudioContext ?? (window as unknown as { webkitAudioContext?: AudioCtor }).webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
    return ctx;
  } catch { return null; }
}

/** Call from a tap or key press so browsers allow audio later: creates the context lazily and resumes it. */
export function primeSound() {
  try { const c = getContext(); if (c && c.state === 'suspended') void c.resume().catch(() => undefined); } catch { /* audio unavailable */ }
}

/** Plays the chime for a right answer. Never throws; silent when off, hidden or unsupported. */
export function playCorrect() {
  try {
    if (!current()) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    const c = getContext();
    if (!c) return;
    if (c.state === 'suspended') void c.resume().catch(() => undefined);
    const now = c.currentTime;
    for (const note of chimeSchedule()) {
      const osc = c.createOscillator(); const amp = c.createGain();
      osc.type = note.type; osc.frequency.value = note.frequency;
      const t0 = now + note.start; const t1 = t0 + note.duration;
      amp.gain.setValueAtTime(0.0001, t0);
      amp.gain.exponentialRampToValueAtTime(note.gain, t0 + 0.02);
      amp.gain.exponentialRampToValueAtTime(0.0001, t1);
      osc.connect(amp); amp.connect(c.destination);
      osc.start(t0); osc.stop(t1 + 0.02);
    }
  } catch { /* audio unavailable: stay silent */ }
}

export function useSoundEnabled(): [boolean, () => void] {
  const on = useSyncExternalStore((cb) => { listeners.add(cb); return () => { listeners.delete(cb); }; }, current, () => true);
  return [on, () => { const next = !on; setSoundPreference(next); if (next) { primeSound(); playCorrect(); } }];
}
