import { NewsBrowser } from '../components/NewsBrowser';
import { useLanguage } from '../lib/useLanguage';

export function NewsFeed({ language: languageProp }: { language?: 'en' | 'hi' }) {
  const context = useLanguage(); const language = languageProp ?? context.language;
  return <section className="space-y-6">
    <header><h1 className="text-4xl">{context.t('currentAffairsHeading')}</h1><p className="mt-2 max-w-2xl text-slate-600">Pick your newspaper and a day. Open any note for the key facts, past questions on the same topic and practice questions.</p></header>
    <NewsBrowser language={language} limit={20} showSearch />
  </section>;
}
