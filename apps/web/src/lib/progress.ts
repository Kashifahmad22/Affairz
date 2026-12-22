import { useQuery } from '@tanstack/react-query';
import { getJson } from './api';

export type Tally = { attempted: number; correct: number; wrong: number; skipped: number; unscored: number; points: number; accuracy: number };
export type Progress = {
  totals: Tally; pyq: Tally; practice: Tally; repeats: number;
  /** Present (true) only when the server's safety ceiling cut the history short, so the figures use the newest answers only. */
  truncated?: boolean;
  streak: { current: number; best: number; studiedToday: boolean };
  today: string;
  days: { date: string; answered: number; correct: number }[];
  bySubject: (Tally & { subject: string })[];
  recent: { id: string; at: string; mode: 'PYQ' | 'PRACTICE'; outcome: 'correct' | 'wrong' | 'skipped' | 'unscored'; points: number; counted?: boolean; question: { id: string; kind?: 'PYQ' | 'CA'; articleId?: string; text: string; year: number } }[];
};

export const isSignedIn = () => Boolean(localStorage.getItem('affairz_token'));
/** The student's UTC offset in minutes, so "today" in their streak is their own calendar day. */
export const tzOffset = () => -new Date().getTimezoneOffset();

export function useProgress() {
  return useQuery({ queryKey: ['progress'], queryFn: () => getJson<Progress>(`/practice/progress?tzOffset=${tzOffset()}`), enabled: isSignedIn(), retry: false, staleTime: 30000 });
}

/** Marks with a sign and at most two decimals: "+1.33", "−0.44", "0". */
export function formatMarks(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  if (rounded === 0) return '0';
  return `${rounded > 0 ? '+' : '−'}${Math.abs(rounded)}`;
}

/** Grid for the activity blocks: weeks (Sunday first) ending with the week that contains today, each cell a day or null after today. */
export function buildWeeks(days: Progress['days'], today: string, weeks = 53) {
  const byDate = new Map(days.map((day) => [day.date, day]));
  const end = new Date(`${today}T00:00:00Z`);
  const start = new Date(end.getTime() - (end.getUTCDay() + (weeks - 1) * 7) * 86400000);
  return Array.from({ length: weeks }, (_, week) => Array.from({ length: 7 }, (_, row) => {
    const date = new Date(start.getTime() + (week * 7 + row) * 86400000);
    const key = date.toISOString().slice(0, 10);
    return date > end ? null : { date: key, answered: byDate.get(key)?.answered ?? 0, correct: byDate.get(key)?.correct ?? 0 };
  }));
}

/** 0 (none) to 4 (most): how dark a block is drawn. */
export const level = (answered: number) => (answered === 0 ? 0 : answered <= 2 ? 1 : answered <= 5 ? 2 : answered <= 10 ? 3 : 4);
