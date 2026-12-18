import { describe, expect, it } from 'vitest'; import { translations } from './i18n';
describe('translations', () => { it('contains the primary navigation in both languages', () => { expect(translations.en.currentAffairs).toBe('Current Affairs'); expect(translations.hi.currentAffairs).toBe('समसामयिकी'); }); });
