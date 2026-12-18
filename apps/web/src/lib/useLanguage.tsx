import * as React from 'react';
import { translations, type Language, type TranslationKey } from '../i18n';
import { applyDocumentLanguage, pick, readStoredLanguage, resolveLanguage, storeLanguage, type Picked } from './language';
import { useMe } from './session';
import { apiRequest } from './api';

type Ctx = { language: Language; setLanguage: (language: Language) => void; t: (key: TranslationKey) => string };
const LanguageContext = React.createContext<Ctx>({ language: 'en', setLanguage: () => undefined, t: (key) => translations.en[key] });

/**
 * Holds the student's language. Precedence: explicit choice on this device (localStorage), then the account's
 * preferredLanguage from GET /auth/me, then English. A choice is also saved to the account (PATCH /auth/me) when signed in;
 * a failure there is ignored because the device choice already applies.
 */
export function LanguageProvider({ children }: React.PropsWithChildren) {
  const [explicit, setExplicit] = React.useState<Language | null>(() => readStoredLanguage());
  const me = useMe();
  const language = resolveLanguage(explicit, me.data?.preferredLanguage);
  // Layout effect: <html lang> changes before the browser paints the new text.
  React.useLayoutEffect(() => { applyDocumentLanguage(language); }, [language]);
  const setLanguage = React.useCallback((next: Language) => {
    storeLanguage(next); setExplicit(next);
    if (localStorage.getItem('affairz_token')) void apiRequest('/auth/me', { method: 'PATCH', body: JSON.stringify({ preferredLanguage: next === 'hi' ? 'HI' : 'EN' }) }).catch(() => undefined);
  }, []);
  const value = React.useMemo<Ctx>(() => ({ language, setLanguage, t: (key) => translations[language][key] }), [language, setLanguage]);
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export const useLanguage = () => React.useContext(LanguageContext);

/** A small tag shown when Hindi was requested but the English text is displayed instead. */
export function EnglishTag() {
  return <span lang="en" title="Hindi not available for this text" className="ml-1.5 inline-block rounded border border-line px-1 align-middle text-[10px] font-semibold leading-4 text-slate-500">English</span>;
}

/** Renders one piece of bilingual text in the active language with a correct lang attribute and the fallback tag. */
export function Localized({ en, hi, as: Tag = 'span', className }: { en: string | null | undefined; hi?: string | null; as?: React.ElementType; className?: string }) {
  const { language } = useLanguage();
  const picked = pick(language, en, hi);
  return <Tag lang={picked.lang} className={className}>{picked.text}{picked.fellBack && picked.lang === 'en' && <EnglishTag />}</Tag>;
}

export { pick };
export type { Picked };
