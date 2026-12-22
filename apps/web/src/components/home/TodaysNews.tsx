import { Link, useSearchParams } from 'react-router-dom';
import { translations, type Language } from '../../i18n';
import { NewsBrowser } from '../NewsBrowser';

/** The newest current-affairs items, with a link to the full list that keeps any filters in the address. */
export function TodaysNews({ language }: { language: Language }) {
  const t = translations[language];
  const [params] = useSearchParams();
  return <section><div className="mb-4 flex items-end justify-between gap-3"><h2>{t.today}</h2><Link to={`/news${params.toString() ? `?${params}` : ''}`} className="text-sm text-pen">View all</Link></div><NewsBrowser language={language} limit={6} compact /></section>;
}
