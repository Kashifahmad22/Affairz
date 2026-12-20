import { beforeEach, describe, expect, it, vi } from 'vitest';
import axe from 'axe-core';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import { fake } from '../test/fakeApi';
import { renderPage } from '../test/renderPage';

vi.mock('../lib/api', async (importActual) => { const actual = await importActual<typeof import('../lib/api')>(); return { ...actual, ...(await import('../test/fakeApi')).makeFakeApi(actual.ApiError) }; });
vi.mock('../lib/sound', () => ({ playCorrect: vi.fn(), primeSound: vi.fn() }));
const { NewsDetail } = await import('./NewsDetail');

const article = {
  id: 'art1', publishedAt: '2026-12-18T00:00:00.000Z', headlineEn: 'Cabinet approves a new rail corridor', summaryEn: 'A summary of the decision.', contentEn: 'The full brief body.',
  importantFacts: ['Cost is ₹10,000 crore', 'Runs through three districts'], sourceName: 'The Hindu', sourceUrl: 'https://www.thehindu.com/a', originalUrl: null, source: { id: 's', name: 'The Hindu', displayPolicy: 'SUMMARY_WITH_LINK' },
  caType: 'SCHEME_OR_POLICY', likelyFormats: ['SINGLE_CORRECT'],
  practiceQuestions: [{ id: 'pq1', format: 'SINGLE_CORRECT', questionEn: 'Which body approved it?', options: [{ label: 'A', textEn: 'Cabinet' }, { label: 'B', textEn: 'Lok Sabha' }] }],
  mappings: [{ relevanceNote: 'Infrastructure is asked often.', pyqQuestion: { id: 'm1', questionEn: 'A mapped past question', paper: { year: 2021, paperName: 'GS Paper I' } } }],
};
const similar = [
  { reason: 'Same kind and subject', question: { id: 's1', questionEn: 'A similar past question', format: 'MULTIPLE_STATEMENTS', paper: { year: 2020, paperName: 'GS Paper I' } } },
  { reason: 'Same subject', question: { id: 's2', questionEn: 'Another similar one', format: 'DESCRIPTIVE', paper: { year: 2019, paperName: 'GS Paper II' } } },
];
const page = (id = 'art1') => renderPage(<Routes><Route path="/news/:id" element={<NewsDetail language="en" />} /></Routes>, `/news/${id}`);

describe('NewsDetail (current behaviour, pinned before the article page is rebuilt)', () => {
  beforeEach(() => {
    fake.reset(); localStorage.clear();
    fake.routes = { '/news/art1': article, '/news/art1/similar-pyqs': similar, '/bookmarks': { news: [], pyqs: [] } };
  });

  it('shows the heading, summary, brief, facts and source details', async () => {
    page();
    expect(await screen.findByRole('heading', { level: 1, name: 'Cabinet approves a new rail corridor' })).toBeTruthy();
    expect(screen.getByText('A summary of the decision.')).toBeTruthy();
    expect(screen.getByText('The full brief body.')).toBeTruthy();
    expect(screen.getByText(/Verified editorial brief · The Hindu · /)).toBeTruthy();
    const facts = screen.getByRole('heading', { name: 'Important facts' }).closest('section')!;
    expect(within(facts).getAllByRole('listitem').map((item) => item.textContent)).toEqual(['Cost is ₹10,000 crore', 'Runs through three districts']);
    expect(screen.getByRole('link', { name: 'Read the original at The Hindu' }).getAttribute('href')).toBe('https://www.thehindu.com/a');
    expect(screen.getByText('Source:')).toBeTruthy();
  });

  it('lists the mapped past question with its relevance note, and the tag-based similar questions', async () => {
    page();
    const related = (await screen.findByRole('heading', { name: 'Related PYQs' })).closest('section')!;
    const mapped = within(related).getByRole('link');
    expect(mapped.getAttribute('href')).toBe('/pyqs/m1');
    expect(within(mapped).getByText('2021 · GS Paper I')).toBeTruthy();
    expect(within(mapped).getByText('Why it matters: Infrastructure is asked often.')).toBeTruthy();
    const likeThis = (await screen.findByRole('heading', { name: 'Past questions like this' })).closest('section')!;
    const links = within(likeThis).getAllByRole('link');
    expect(links.map((link) => link.getAttribute('href'))).toEqual(['/pyqs/s1', '/pyqs/s2']);
    expect(within(links[0]!).getByText('Same kind and subject')).toBeTruthy();
    expect(within(links[0]!).getByText('Statement-wise')).toBeTruthy();
    expect(within(links[1]!).queryByText('Descriptive')).toBeNull();
    expect(likeThis.outerHTML).toMatchSnapshot('past questions like this');
  });

  it('says so when there are no mapped questions, and hides the similar block when there are none', async () => {
    fake.routes = { ...fake.routes, '/news/art1': { ...article, mappings: [] }, '/news/art1/similar-pyqs': [] };
    page();
    expect(await screen.findByText('No verified related PYQs yet.')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Past questions like this' })).toBeNull();
  });

  it('shows the full text only when the API sends it (licensed sources)', async () => {
    const { unmount } = page();
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByRole('heading', { name: 'Full text' })).toBeNull();
    unmount();
    fake.routes = { ...fake.routes, '/news/art1': { ...article, fullText: 'Licensed full text body.' } };
    page();
    expect(await screen.findByText('Licensed full text body.')).toBeTruthy();
  });

  it('does not link an unsafe source address', async () => {
    fake.routes = { ...fake.routes, '/news/art1': { ...article, sourceUrl: 'javascript:alert(1)', originalUrl: 'javascript:alert(2)' } };
    page();
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByRole('link', { name: /Read the original/ })).toBeNull();
    expect(document.querySelector('a[href^="javascript"]')).toBeNull();
  });

  it('saves the article through the bookmarks endpoint', async () => {
    fake.routes = { ...fake.routes, '/bookmarks': (request: { init?: RequestInit }) => (request.init?.method === 'POST' ? { ok: true } : { news: [], pyqs: [] }) };
    page();
    fireEvent.click(await screen.findByRole('button', { name: 'Save article' }));
    await waitFor(() => expect(fake.calls.some((call) => call.path === '/bookmarks' && call.init?.method === 'POST' && call.init.body === JSON.stringify({ type: 'news', id: 'art1' }))).toBe(true));
  });

  it('reveals the answer only after an option is chosen, and locks the options', async () => {
    fake.routes = { ...fake.routes, '/news/practice/pq1/check': { correct: false, correctLabel: 'A', explanationEn: 'The Cabinet approves such projects.' } };
    const { container } = page();
    const practice = (await screen.findByRole('heading', { name: 'Practice on this news' })).closest('section')!;
    expect(container.innerHTML).not.toMatch(/correctLabel|correctOptionId|The Cabinet approves such projects/);
    fireEvent.click(within(practice).getByRole('button', { name: /Lok Sabha/ }));
    expect(await within(practice).findByText(/Not quite\. The answer is A\./)).toBeTruthy();
    expect(within(practice).getByText(/The Cabinet approves such projects\./)).toBeTruthy();
    for (const option of within(practice).getAllByRole('button')) expect((option as HTMLButtonElement).disabled).toBe(true);
    expect(fake.calls.filter((call) => call.path === '/news/practice/pq1/check')).toHaveLength(1);
  });

  it('shows a retryable error line when the check fails, and keeps the options usable', async () => {
    fake.routes = { ...fake.routes, '/news/practice/pq1/check': () => { throw new Error('offline'); } };
    page();
    const practice = (await screen.findByRole('heading', { name: 'Practice on this news' })).closest('section')!;
    fireEvent.click(within(practice).getByRole('button', { name: /Cabinet/ }));
    expect(await within(practice).findByRole('alert')).toBeTruthy();
    expect((within(practice).getByRole('button', { name: /Cabinet/ }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('shows a loading state, then "Article unavailable" when the article cannot be loaded', async () => {
    fake.routes = {};
    page('missing');
    expect(screen.getByRole('status', { name: 'Loading article' })).toBeTruthy();
    expect(await screen.findByText('Article unavailable.')).toBeTruthy();
  });

  it('never receives source text or an answer key, and has no axe violations', async () => {
    const { container } = page();
    await screen.findByRole('heading', { level: 1 });
    expect(container.innerHTML).not.toMatch(/sourceText|correctOptionId|correctLabel/);
    const result = await axe.run(container, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } });
    expect(result.violations.map((violation) => violation.id)).toEqual([]);
  });
});
