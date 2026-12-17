import { NewsBrowser } from '../components/NewsBrowser';

export function NewsFeed({ language }: { language: 'en' | 'hi' }) {
  return <section className="space-y-6"><div><p className="text-sm uppercase tracking-[.2em] text-saffron">UPPCS / Editorial brief</p><h1 className="mt-2 text-4xl">{language === 'en' ? 'Current affairs' : 'समसामयिकी'}</h1><p className="mt-2 max-w-2xl text-slate-600">Each item shows the kind of news it is and the question styles UPPCS could use for it. Filter by subject, kind or style.</p></div><NewsBrowser language={language} limit={20} showSearch /></section>;
}
