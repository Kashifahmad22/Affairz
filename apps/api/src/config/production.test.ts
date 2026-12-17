import { describe, expect, it } from 'vitest';
import { productionProblems } from './production';

const good = { NODE_ENV: 'production', JWT_SECRET: 'x'.repeat(40).replace(/x/g, 'k'), WEB_ORIGINS: 'https://app.example.com' };

describe('productionProblems', () => {
  it('accepts a proper production configuration', () => expect(productionProblems(good)).toEqual([]));
  it('does not police development', () => expect(productionProblems({ JWT_SECRET: 'short', WEB_ORIGINS: 'http://localhost:5173' })).toEqual([]));
  it('rejects a short or placeholder secret', () => {
    expect(productionProblems({ ...good, JWT_SECRET: 'short' })).toHaveLength(1);
    expect(productionProblems({ ...good, JWT_SECRET: 'replace-with-a-long-random-secret-0123456789' }).join()).toMatch(/placeholder/);
  });
  it('requires https website addresses and no localhost', () => {
    expect(productionProblems({ ...good, WEB_ORIGINS: undefined }).join()).toMatch(/must list/);
    expect(productionProblems({ ...good, WEB_ORIGINS: 'http://localhost:5173' }).join()).toMatch(/https/);
    expect(productionProblems({ ...good, WEB_ORIGINS: 'http://app.example.com' }).join()).toMatch(/https/);
  });
});
