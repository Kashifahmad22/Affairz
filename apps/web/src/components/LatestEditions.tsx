import { Link } from 'react-router-dom';
import { useLanguage } from '../lib/useLanguage';
import { dayMonthYear, useLatestEditions, weekdayShort } from '../lib/editions';

/** The newest daily editions (one card per paper per day), so a student can jump straight to today's brief for the paper they read. */
export function LatestEditions() {
  const editions = useLatestEditions(6);
  const { t } = useLanguage();
  if (!editions.data?.length) return null;
  return <section aria-label="Latest daily editions">
    <div className="mb-3 flex items-end justify-between gap-3"><h2>{t('dailyEditions')}</h2><Link to="/news" className="inline-flex min-h-[44px] items-center text-sm font-semibold text-pen underline-offset-4 hover:underline">All dates</Link></div>
    <div className="rail">
      {editions.data.map((edition) => <Link key={`${edition.paper}-${edition.date}`} to={`/news?source=${edition.paper}&month=${edition.date.slice(0, 7)}&date=${edition.date}`} className="card-link flex min-h-[44px] w-[15rem] flex-col justify-center p-4">
        <span className="text-xs font-semibold text-pen">{weekdayShort(edition.date)} · {dayMonthYear(edition.date)}</span>
        <span className="mt-1 font-display text-lg font-bold leading-tight">{edition.paperName}</span>
        {edition.editionLabel && <span className="text-xs text-slate-600">{edition.editionLabel}</span>}
      </Link>)}
    </div>
  </section>;
}
