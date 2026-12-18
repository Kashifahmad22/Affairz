import type { Language } from '../i18n';

export const LANGUAGE_KEY = 'affairz_language';

/** Accepts only the two supported codes (any case); anything else is "no choice". */
export function parseLanguage(value: unknown): Language | null {
  if (typeof value !== 'string') return null;
  const v = value.trim().toLowerCase();
  return v === 'en' || v === 'hi' ? v : null;
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;
const defaultStorage = (): StorageLike | null => { try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; } };

/** The language the student explicitly chose on this device, or null. */
export function readStoredLanguage(storage: StorageLike | null = defaultStorage()): Language | null {
  try { return storage ? parseLanguage(storage.getItem(LANGUAGE_KEY)) : null; } catch { return null; }
}

export function storeLanguage(language: Language, storage: StorageLike | null = defaultStorage()): void {
  try { storage?.setItem(LANGUAGE_KEY, language); } catch { /* private mode or full storage: the choice still applies for this visit */ }
}

/** Precedence: explicit local choice, then the account preference (API enum EN/HI), then English. */
export function resolveLanguage(explicit: Language | null, account: unknown): Language {
  return explicit ?? parseLanguage(account) ?? 'en';
}

/** Keeps <html lang> in step with the active language (screen readers, hyphenation, font selection). */
export function applyDocumentLanguage(language: Language, doc: { documentElement: { lang: string } } | undefined = typeof document === 'undefined' ? undefined : document): void {
  if (doc) doc.documentElement.lang = language;
}

/** Called once before first render so <html lang> is right before paint. Returns the language it applied. */
export function bootstrapLanguage(storage: StorageLike | null = defaultStorage(), doc?: { documentElement: { lang: string } }): Language {
  const language = readStoredLanguage(storage) ?? 'en';
  applyDocumentLanguage(language, doc);
  return language;
}

export type Picked = { text: string; lang: Language; fellBack: boolean };

const present = (value: string | null | undefined): value is string => typeof value === 'string' && value.trim() !== '';

/**
 * Chooses the text for the active language. Hindi selected but missing: the English text is returned with `fellBack`
 * so the UI can tag it. Never returns empty content when either language has text.
 */
export function pick(language: Language, en: string | null | undefined, hi: string | null | undefined): Picked {
  if (language === 'hi') {
    if (present(hi)) return { text: hi, lang: 'hi', fellBack: false };
    return { text: present(en) ? en : '', lang: 'en', fellBack: present(en) };
  }
  if (present(en)) return { text: en, lang: 'en', fellBack: false };
  return present(hi) ? { text: hi, lang: 'hi', fellBack: true } : { text: '', lang: 'en', fellBack: false };
}

/** Per-element choice for a list of options: each option falls back on its own. */
export function pickOptions<T extends { textEn: string; textHi?: string | null }>(language: Language, options: T[]): (T & { picked: Picked })[] {
  return options.map((option) => ({ ...option, picked: pick(language, option.textEn, option.textHi) }));
}
