import { describe, expect, it } from 'vitest';
import { answerKeyLabel } from './answerKey';

describe('answerKeyLabel', () => {
  it('discloses unofficial and provisional keys', () => {
    expect(answerKeyLabel('UNOFFICIAL')).toBe('Unofficial answer key (not verified against UPPSC)');
    expect(answerKeyLabel('PROVISIONAL')).toBe('Provisional key');
  });
  it('shows nothing for final, none, unknown or missing kinds', () => {
    for (const kind of ['FINAL', 'NONE', 'SOMETHING', '', undefined, null]) expect(answerKeyLabel(kind)).toBeUndefined();
  });
});
