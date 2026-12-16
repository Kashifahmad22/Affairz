import { describe, expect, it } from 'vitest';
import { safeHref } from './safeHref';

describe('safeHref', () => {
  it('allows http and https', () => { expect(safeHref('https://example.com/a')).toBe('https://example.com/a'); expect(safeHref('http://example.com')).toBe('http://example.com'); });
  it('rejects script and data schemes', () => { expect(safeHref('javascript:alert(1)')).toBeUndefined(); expect(safeHref('data:text/html,x')).toBeUndefined(); });
  it('rejects relative text, empty and missing values', () => { expect(safeHref('not a url')).toBeUndefined(); expect(safeHref('/relative')).toBeUndefined(); expect(safeHref('')).toBeUndefined(); expect(safeHref(undefined)).toBeUndefined(); expect(safeHref(null)).toBeUndefined(); });
});
