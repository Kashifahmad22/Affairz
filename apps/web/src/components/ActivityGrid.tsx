import { useEffect, useMemo, useRef } from 'react';
import { buildWeeks, level, type Progress } from '../lib/progress';

const shade = ['bg-heat-0 border border-line', 'bg-heat-1', 'bg-heat-2', 'bg-heat-3', 'bg-heat-4'];
const monthName = (date: string) => new Date(`${date}T00:00:00Z`).toLocaleString('en', { month: 'short', timeZone: 'UTC' });
const dayLabel = (date: string) => new Date(`${date}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

/** Blocks for the last year, one per day, darker the more questions were answered (like a code-contribution graph). */
export function ActivityGrid({ days, today }: { days: Progress['days']; today: string }) {
  const weeks = useMemo(() => buildWeeks(days, today), [days, today]);
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => { if (scroller.current) scroller.current.scrollLeft = scroller.current.scrollWidth; }, [weeks]);
  const total = days.reduce((sum, day) => sum + day.answered, 0);
  const months = weeks.map((week, index) => { const first = week.find(Boolean); return first && (index === 0 || monthName(first.date) !== monthName(weeks[index - 1]!.find(Boolean)!.date)) ? { index, label: monthName(first.date) } : null; });
  return <figure className="space-y-2">
    <figcaption className="text-sm text-slate-600">{total} questions answered on {days.length} days in the last year</figcaption>
    <div ref={scroller} className="overflow-x-auto pb-2" tabIndex={0} aria-label="Activity over the last year, scrolls sideways">
      <div className="inline-block min-w-max">
        <div className="mb-1 flex gap-[3px] pl-0 text-xs text-slate-600" aria-hidden="true">{weeks.map((_, index) => <span key={index} className="w-[13px] overflow-visible whitespace-nowrap">{months[index]?.label ?? ''}</span>)}</div>
        <div className="flex gap-[3px]" role="img" aria-label={`${total} questions answered over the last year`}>
          {weeks.map((week, index) => <div key={index} className="flex flex-col gap-[3px]">{week.map((cell, row) => cell ? <span key={row} title={`${dayLabel(cell.date)}: ${cell.answered ? `${cell.answered} answered, ${cell.correct} correct` : 'no questions'}`} className={`h-[13px] w-[13px] rounded-[3px] ${shade[level(cell.answered)]}`} /> : <span key={row} className="h-[13px] w-[13px]" />)}</div>)}
        </div>
      </div>
    </div>
    <div className="flex items-center justify-end gap-1.5 text-xs text-slate-600" aria-hidden="true">Less{shade.map((cls, i) => <span key={i} className={`h-[13px] w-[13px] rounded-[3px] ${cls}`} />)}More</div>
  </figure>;
}
