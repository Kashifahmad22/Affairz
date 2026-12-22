/** Date and window rules for the admin insights (decisions D3 and the approved C0 limits). All day boundaries are Indian Standard Time. */
export const TIME_ZONE = 'Asia/Kolkata';
export const DEFAULT_WINDOW_DAYS = 30;
export const MAX_WINDOW_DAYS = 90;
const IST_OFFSET_MS = 330 * 60_000;
const DAY_MS = 86_400_000;

/** A whole number of days from 1 to 90; missing means 30. */
export function parseWindow(raw: unknown): number | { error: string } {
  if (raw === undefined) return DEFAULT_WINDOW_DAYS;
  if (typeof raw !== 'string' || !/^\d+$/.test(raw)) return { error: `window must be a whole number of days from 1 to ${MAX_WINDOW_DAYS}` };
  const days = Number(raw);
  return days >= 1 && days <= MAX_WINDOW_DAYS ? days : { error: `window must be a whole number of days from 1 to ${MAX_WINDOW_DAYS}` };
}

/** The IST calendar date (YYYY-MM-DD) of an instant. */
export const istDate = (at: Date) => new Date(at.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);

/** The instant at which the IST day containing `at` began. */
export const istDayStart = (at: Date) => new Date(Date.parse(`${istDate(at)}T00:00:00Z`) - IST_OFFSET_MS);

/** The last `days` IST dates ending with today (oldest first) and the instant the first of them began. */
export function windowDays(now: Date, days: number) {
  const todayStart = istDayStart(now);
  const start = new Date(todayStart.getTime() - (days - 1) * DAY_MS);
  const dates = Array.from({ length: days }, (_, i) => istDate(new Date(start.getTime() + i * DAY_MS + IST_OFFSET_MS)));
  return { start, dates };
}

/** One entry per date; a date with no rows is 0 because the day was counted and nothing happened. */
export function fillDaily(dates: string[], rows: { d: string; n: number }[]) {
  const byDate = new Map(rows.map((row) => [row.d, row.n]));
  return dates.map((date) => ({ date, count: byDate.get(date) ?? 0 }));
}
