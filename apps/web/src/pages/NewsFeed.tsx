import { NewsBrowser } from '../components/NewsBrowser';

export function NewsFeed({ language }: { language: 'en' | 'hi' }) {
  return <section className="space-y-6">
    <header><h1 className="text-4xl">{language === 'en' ? 'Current affairs' : 'समसामयिकी'}</h1><p className="mt-2 max-w-2xl text-slate-600">Pick your newspaper and a day. Open any note for the key facts, past questions on the same topic and practice questions.</p></header>
    <NewsBrowser language={language} limit={20} showSearch />
  </section>;
}
