import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { LanguageSwitch } from '../components/Layout';
import { EnglishTag, Localized } from './useLanguage';
import { PyqAnswer } from '../components/PyqAnswer';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

describe('LanguageSwitch', () => {
  it('exposes stable accessible names and marks the active language', () => {
    const html = renderToStaticMarkup(<LanguageSwitch language="hi" onChange={() => undefined} />);
    expect(html).toContain('role="group"'); expect(html).toContain('aria-label="Language / भाषा"');
    expect(html).toMatch(/aria-label="English"[^>]*aria-pressed="false"/); expect(html).toMatch(/aria-label="Hindi"[^>]*aria-pressed="true"/);
    expect(html).toContain('lang="hi">हिं<');
  });
});

describe('Localized (default English context)', () => {
  it('renders English with an en lang attribute and no tag', () => {
    const html = renderToStaticMarkup(<Localized en="Hello" hi="नमस्ते" />);
    expect(html).toContain('lang="en"'); expect(html).toContain('Hello'); expect(html).not.toContain('>English<');
  });
  it('EnglishTag is itself tagged English', () => { expect(renderToStaticMarkup(<EnglishTag />)).toContain('lang="en"'); });
});

describe('PyqAnswer', () => {
  it('renders English question and options by default', () => {
    const html = renderToStaticMarkup(<QueryClientProvider client={new QueryClient()}><MemoryRouter><PyqAnswer question={{ id: 'q', questionEn: 'Which river?', questionHi: 'कौन सी नदी?', options: [{ id: 'a', label: 'A', textEn: 'Ganga', textHi: 'गंगा' }] }} /></MemoryRouter></QueryClientProvider>);
    expect(html).toContain('Which river?'); expect(html).toContain('Ganga'); expect(html).not.toContain('गंगा');
  });
});
