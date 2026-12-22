import { describe, expect, it } from 'vitest';
import { shortcutFor } from './shortcuts';

const press = (key: string, extra: object = {}) => shortcutFor({ key, target: { tagName: 'BODY' }, ...extra }, 4);

describe('shortcutFor', () => {
  it('chooses an option with 1–4 or A–D in either case', () => {
    expect(press('1')).toEqual({ type: 'choose', index: 0 });
    expect(press('4')).toEqual({ type: 'choose', index: 3 });
    expect(press('b')).toEqual({ type: 'choose', index: 1 });
    expect(press('D')).toEqual({ type: 'choose', index: 3 });
  });
  it('ignores keys for options that do not exist', () => {
    expect(shortcutFor({ key: '3', target: { tagName: 'BODY' } }, 2)).toBeNull();
    expect(shortcutFor({ key: 'c', target: { tagName: 'BODY' } }, 2)).toBeNull();
    expect(press('5')).toBeNull();
    expect(press('e')).toBeNull();
  });
  it('moves on with N or Enter', () => {
    expect(press('n')).toEqual({ type: 'next' });
    expect(press('N')).toEqual({ type: 'next' });
    expect(press('Enter')).toEqual({ type: 'next' });
  });
  it('does nothing inside form fields and editable text', () => {
    for (const tagName of ['INPUT', 'TEXTAREA', 'SELECT']) expect(shortcutFor({ key: 'a', target: { tagName } }, 4)).toBeNull();
    expect(shortcutFor({ key: 'n', target: { tagName: 'DIV', isContentEditable: true } }, 4)).toBeNull();
  });
  it('leaves Enter on a focused button or link to the browser', () => {
    expect(press('Enter', { target: { tagName: 'BUTTON' } })).toBeNull();
    expect(press('Enter', { target: { tagName: 'A' } })).toBeNull();
    expect(press('n', { target: { tagName: 'BUTTON' } })).toEqual({ type: 'next' });
  });
  it('does nothing with Ctrl, Cmd or Alt held, or on key repeat', () => {
    expect(press('a', { ctrlKey: true })).toBeNull();
    expect(press('n', { metaKey: true })).toBeNull();
    expect(press('1', { altKey: true })).toBeNull();
    expect(press('n', { repeat: true })).toBeNull();
  });
});
