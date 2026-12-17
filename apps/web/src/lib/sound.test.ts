import { describe, expect, it } from 'vitest';
import { chimeSchedule, parseSoundPreference } from './sound';

describe('sound', () => {
  it('is on by default and only off when explicitly off', () => {
    expect(parseSoundPreference(null)).toBe(true);
    expect(parseSoundPreference(undefined)).toBe(true);
    expect(parseSoundPreference('on')).toBe(true);
    expect(parseSoundPreference('off')).toBe(false);
    expect(parseSoundPreference('false')).toBe(false);
    expect(parseSoundPreference('0')).toBe(false);
  });
  it('schedules three rising notes in about 300 ms at low gain', () => {
    const notes = chimeSchedule();
    expect(notes).toHaveLength(3);
    for (let i = 1; i < notes.length; i++) { expect(notes[i]!.frequency).toBeGreaterThan(notes[i - 1]!.frequency); expect(notes[i]!.start).toBeGreaterThan(notes[i - 1]!.start); }
    const end = Math.max(...notes.map((n) => n.start + n.duration));
    expect(end).toBeGreaterThanOrEqual(0.25); expect(end).toBeLessThanOrEqual(0.35);
    for (const n of notes) { expect(n.gain).toBeGreaterThan(0); expect(n.gain).toBeLessThanOrEqual(0.12); expect(['sine', 'triangle']).toContain(n.type); }
  });
  it('clamps loud peaks', () => { expect(Math.max(...chimeSchedule(1).map((n) => n.gain))).toBeLessThanOrEqual(0.12); });
});
