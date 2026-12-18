import { describe, expect, it } from 'vitest'; import { translations } from './i18n';
describe('translations', () => {
  it('contains the primary navigation in both languages', () => { expect(translations.en.currentAffairs).toBe('Current Affairs'); expect(translations.hi.currentAffairs).toBe('समसामयिकी'); });
  it('has every key in both languages (untranslated Hindi stays English, never undefined)', () => { for (const key of Object.keys(translations.en) as (keyof typeof translations.en)[]) { expect(translations.hi[key]).toBeTruthy(); } });
  it('translates the main navigation into Hindi', () => { for (const key of ['home', 'pyqs', 'study', 'practice', 'profile'] as const) expect(translations.hi[key]).not.toBe(translations.en[key]); });
});
