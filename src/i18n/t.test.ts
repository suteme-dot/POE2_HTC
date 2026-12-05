import { describe, expect, it, vi } from 'vitest';
import { t } from './index.ts';

describe('t', () => {
  it('returns the Japanese string when the English source is in the dictionary', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(t('Find plans')).toBe('プランを検索');
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it('keeps the English source when the dictionary has no entry', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(t('Not in the dictionary')).toBe('Not in the dictionary');
    if (import.meta.env.DEV) {
      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn.mock.calls[0]?.[0]).toBe('[i18n] untranslated: Not in the dictionary');
    } else {
      expect(warn).not.toHaveBeenCalled();
    }
    warn.mockRestore();
  });

  it('warns once per missing string while developing', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(t('Missing once')).toBe('Missing once');
    expect(t('Missing once')).toBe('Missing once');
    if (import.meta.env.DEV) expect(warn).toHaveBeenCalledTimes(1);
    else expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it('fills {name} placeholders, including on the English fallback', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(t('{n} attempts', { n: 3 })).toBe('3 attempts');
    expect(t('{a} then {a}', { a: 'x' })).toBe('x then x');
    expect(t('{a}-{b}', { a: 'left', b: 2 })).toBe('left-2');
    // A value is inserted as text. `$&` must not become the matched placeholder.
    expect(t('cost {n}', { n: '$&' })).toBe('cost $&');
    expect(t('Find plans', { n: 1 })).toBe('プランを検索');
    warn.mockRestore();
  });
});
