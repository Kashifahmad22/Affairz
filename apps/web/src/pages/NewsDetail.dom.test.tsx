import { beforeEach, describe, expect, it, vi } from 'vitest';
import axe from 'axe-core';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import { fake } from '../test/fakeApi';
import { renderPage } from '../test/renderPage';

vi.mock('../lib/api', async (importActual) => { const actual = await importActual<typeof import('../lib/api')>(); return { ...actual, ...(await import('../test/fakeApi')).makeFakeApi(actual.ApiError) }; });
vi.mock('../lib/sound', () => ({ playCorrect: vi.fn(), primeSound: vi.fn() }));
const { NewsDetail } = await import('./NewsDetail');
const { ApiError } = await import('../lib/api');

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

describe('NewsDetail', () => {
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
    const facts = screen.getByRole('heading', { name: 'Key facts' }).closest('section')!;
    expect(within(facts).getAllByRole('listitem').map((item) => item.querySelector('span')!.textContent)).toEqual(['Cost is ₹10,000 crore', 'Runs through three districts']);
    expect(screen.getByRole('link', { name: 'Read the original at The Hindu' }).getAttribute('href')).toBe('https://www.thehindu.com/a');
    expect(screen.getByText('Source:')).toBeTruthy();
  });

  it('merges editor-mapped and tag-matched past questions into one list, mapped first, each once', async () => {
    fake.routes = { ...fake.routes, '/news/art1/similar-pyqs': [...similar, { reason: 'Same subject', question: { id: 'm1', questionEn: 'A mapped past question', paper: { year: 2021, paperName: 'GS Paper I' } } }] };
    page();
    const connected = (await screen.findByRole('heading', { name: 'Connected PYQs' })).closest('section')!;
    const links = within(connected).getAllByRole('link');
    expect(links.map((link) => link.getAttribute('href'))).toEqual(['/pyqs/m1', '/pyqs/s1', '/pyqs/s2']);
    expect(within(links[0]!).getByText('2021 · GS Paper I')).toBeTruthy();
    expect(within(links[0]!).getByText('Mapped by an editor')).toBeTruthy();
    expect(within(links[0]!).getByText("Editor's note: Infrastructure is asked often.")).toBeTruthy();
    expect(within(links[1]!).getByText('Same kind and subject')).toBeTruthy();
    expect(within(links[1]!).getByText('Statement-wise')).toBeTruthy();
    expect(within(links[2]!).queryByText('Descriptive')).toBeNull();
    expect(connected.outerHTML).toMatchSnapshot('connected pyqs');
  });

  it('leaves out the connected-PYQs section when nothing is connected', async () => {
    fake.routes = { ...fake.routes, '/news/art1': { ...article, mappings: [] }, '/news/art1/similar-pyqs': [] };
    page();
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByRole('heading', { name: 'Connected PYQs' })).toBeNull();
    expect(screen.queryByText(/No verified related PYQs/)).toBeNull();
  });

  it('explains why it matters from the saved tags only, leaving out what is missing', async () => {
    fake.routes = { ...fake.routes, '/news/art1': { ...article, subjects: [{ subject: { id: 'x', nameEn: 'Indian Economy' } }], topics: [], examinations: [{ examination: { id: 'e', code: 'UPPCS', name: 'Long name' } }] } };
    page();
    const why = (await screen.findByRole('heading', { name: 'Why it matters' })).closest('section')!;
    const terms = within(why).getAllByRole('term').map((term) => term.textContent);
    expect(terms).toEqual(['Subjects', 'Kind of news', 'Likely question styles', 'Exams', 'Past questions']);
    expect(within(why).getByText('Indian Economy')).toBeTruthy();
    expect(within(why).getByText('Schemes and policies')).toBeTruthy();
    expect(within(why).getByText('Single question')).toBeTruthy();
    expect(within(why).getByText('UPPCS')).toBeTruthy();
    expect(within(why).getByText('3 connected questions')).toBeTruthy();
  });

  it('shows no "Why it matters" panel, and no jump links, for a bare article', async () => {
    fake.routes = { ...fake.routes, '/news/art1': { id: 'art1', headlineEn: 'Bare', summaryEn: 's', contentEn: 'Body', sourceName: 'The Hindu', mappings: [] }, '/news/art1/similar-pyqs': [] };
    page();
    await screen.findByRole('heading', { level: 1, name: 'Bare' });
    expect(screen.queryByRole('heading', { name: 'Why it matters' })).toBeNull();
    expect(screen.queryByRole('navigation', { name: 'On this page' })).toBeNull();
    expect(screen.getAllByRole('heading', { level: 2 }).filter((heading) => !heading.className.includes('sr-only'))).toHaveLength(0);
  });

  it('offers jump links to the sections that exist, and moves focus to the heading', async () => {
    const scroll = vi.fn(); window.HTMLElement.prototype.scrollIntoView = scroll;
    page();
    const nav = await screen.findByRole('navigation', { name: 'On this page' });
    expect(within(nav).getAllByRole('link').map((link) => link.textContent)).toEqual(['Read', 'Facts', 'PYQs', 'Practice']);
    fireEvent.click(within(nav).getByRole('link', { name: 'Practice' }));
    expect(scroll).toHaveBeenCalled();
    expect(document.activeElement?.textContent).toBe('Practice this article');
    expect(window.location.hash).toBe('');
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

  describe('key facts for revision', () => {
    const factsList = async () => (await screen.findByRole('heading', { name: 'Key facts' })).closest('section')!;
    it('adds a fact to revision and removes it again, announcing each and keeping it after a reload', async () => {
      localStorage.removeItem('affairz_saved_facts'); page();
      const button = await within(await factsList()).findByRole('button', { name: /Add to revision: Cost is/ });
      expect(button.getAttribute('aria-pressed')).toBe('false');
      fireEvent.click(button);
      expect(button.getAttribute('aria-pressed')).toBe('true');
      expect(JSON.parse(localStorage.getItem('affairz_saved_facts')!)[0]).toMatchObject({ articleId: 'art1', index: 0, text: 'Cost is ₹10,000 crore', headline: article.headlineEn });
      await waitFor(() => expect(screen.getAllByRole('status').map((n) => n.textContent).join()).toContain('Added to revision'));
      fireEvent.click(button);
      expect(button.getAttribute('aria-pressed')).toBe('false'); expect(localStorage.getItem('affairz_saved_facts')).toBe('[]');
    });
    it('shows a message instead of failing silently when storage is blocked', async () => {
      page(); const button = await within(await factsList()).findByRole('button', { name: /Add to revision: Cost is/ });
      vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => { throw new Error('blocked'); } });
      try { fireEvent.click(button); expect(await screen.findByText('Saving is unavailable in this browser.')).toBeTruthy(); expect(button.getAttribute('aria-pressed')).toBe('false'); } finally { vi.unstubAllGlobals(); }
    });
  });

  it('saves the article through the bookmarks endpoint', async () => {
    fake.routes = { ...fake.routes, '/bookmarks': (request: { init?: RequestInit }) => (request.init?.method === 'POST' ? { ok: true } : { news: [], pyqs: [] }) };
    page();
    fireEvent.click(await screen.findByRole('button', { name: 'Save article' }));
    await waitFor(() => expect(fake.calls.some((call) => call.path === '/bookmarks' && call.init?.method === 'POST' && call.init.body === JSON.stringify({ type: 'news', id: 'art1' }))).toBe(true));
  });

  // B4.0 characterisation: what the save control does today. B4.4 changes the control to a toggle; these pin the current behaviour first.
  it('shows Saved when the article is already saved, and pressing it removes the article from saved and announces it', async () => {
    let saved = true;
    fake.routes = { ...fake.routes, '/bookmarks': () => ({ news: saved ? [{ currentAffairId: 'art1', currentAffair: { id: 'art1', headlineEn: 'x' } }] : [], pyqs: [] }), '/bookmarks/news/art1': () => { saved = false; return {}; } };
    page();
    const button = await screen.findByRole('button', { name: 'Saved' });
    expect(button.getAttribute('aria-describedby')).toBeTruthy();
    fireEvent.click(button);
    expect(await screen.findByRole('button', { name: 'Save article' })).toBeTruthy();
    await waitFor(() => expect(screen.getAllByRole('status').map((node) => node.textContent)).toContain('Removed from your saved list.'));
    expect(fake.calls.some((call) => call.path === '/bookmarks/news/art1' && call.init?.method === 'DELETE')).toBe(true);
  });

  it('shows an alert when removing a saved article fails and keeps it saved', async () => {
    fake.routes = { ...fake.routes, '/bookmarks': { news: [{ currentAffairId: 'art1', currentAffair: { id: 'art1', headlineEn: 'x' } }], pyqs: [] }, '/bookmarks/news/art1': () => { throw new ApiError('Server error', undefined, 500); } };
    page();
    fireEvent.click(await screen.findByRole('button', { name: 'Saved' }));
    expect((await screen.findByRole('alert')).textContent).toContain('Could not update your saved list');
    expect(screen.getByRole('button', { name: 'Saved' })).toBeTruthy();
  });

  it('turns the control into Saved once the save succeeds', async () => {
    let saved = false;
    fake.routes = { ...fake.routes, '/bookmarks': (request: { init?: RequestInit }) => { if (request.init?.method === 'POST') { saved = true; return { ok: true }; } return { news: saved ? [{ currentAffairId: 'art1' }] : [], pyqs: [] }; } };
    page();
    fireEvent.click(await screen.findByRole('button', { name: 'Save article' }));
    expect(await screen.findByRole('button', { name: 'Saved' })).toBeTruthy();
  });

  const reply = (extra = {}) => ({ isCorrect: false, outcome: 'wrong', points: -0.33, repeat: false, correctOptionId: 'A', explanationEn: 'The Cabinet approves such projects.', ...extra });
  const attemptRow = (id: string) => ({ id, at: '2026-12-20T10:00:00.000Z', mode: 'PRACTICE', outcome: 'wrong', points: -0.33, question: { id: 'ca:pq1', kind: 'CA', text: 't', year: 2026 } });
  const saves = () => fake.calls.filter((call) => call.path === '/practice/ca-attempts');

  it('reveals the answer only after an option is chosen, locks the options, and saves nothing for a visitor', async () => {
    fake.routes = { ...fake.routes, '/practice/ca-check': reply() };
    const { container } = page();
    const practice = (await screen.findByRole('heading', { name: 'Practice this article' })).closest('section')!;
    expect(practice.textContent).toMatch(/AI-drafted/);
    expect(practice.textContent).toMatch(/not previous-year questions/);
    expect(container.innerHTML).not.toMatch(/correctLabel|correctOptionId|The Cabinet approves such projects/);
    fireEvent.click(within(practice).getByRole('button', { name: /Lok Sabha/ }));
    expect(await within(practice).findByText(/Not quite\. The answer is A\./)).toBeTruthy();
    expect(within(practice).getByText(/The Cabinet approves such projects\./)).toBeTruthy();
    for (const option of within(practice).getAllByRole('button')) expect((option as HTMLButtonElement).disabled).toBe(true);
    expect(fake.calls.filter((call) => call.path === '/practice/ca-check')).toHaveLength(1);
    expect(saves()).toHaveLength(0);
  });

  it('saves a signed-in answer exactly once, even when the option is tapped twice', async () => {
    localStorage.setItem('affairz_token', 'student');
    fake.routes = { ...fake.routes, '/practice/progress': { recent: [] }, '/practice/ca-attempts': reply({ isCorrect: true, outcome: 'correct', points: 1, correctOptionId: 'A' }) };
    page();
    const practice = (await screen.findByRole('heading', { name: 'Practice this article' })).closest('section')!;
    const option = within(practice).getByRole('button', { name: /Cabinet/ });
    fireEvent.click(option); fireEvent.click(option);
    expect(await within(practice).findByText('Correct.')).toBeTruthy();
    expect(saves()).toHaveLength(1);
    expect(JSON.parse(String(saves()[0]!.init?.body))).toEqual({ questionId: 'pq1', label: 'A' });
  });

  it('says so when the answer was already counted', async () => {
    localStorage.setItem('affairz_token', 'student');
    fake.routes = { ...fake.routes, '/practice/progress': { recent: [] }, '/practice/ca-attempts': reply({ repeat: true, points: 0 }) };
    page();
    fireEvent.click(await screen.findByRole('button', { name: /Lok Sabha/ }));
    expect(await screen.findByText(/earns no extra points/)).toBeTruthy();
  });

  it('after a lost response, a retry checks the saved attempt instead of saving a second one', async () => {
    localStorage.setItem('affairz_token', 'student');
    let recent: unknown[] = [];
    let first = true;
    fake.routes = { ...fake.routes, '/practice/progress': () => ({ recent }), '/practice/ca-check': reply(), '/practice/ca-attempts': () => { if (first) { first = false; recent = [attemptRow('saved-1')]; throw new TypeError('Failed to fetch'); } return reply(); } };
    page();
    const practice = (await screen.findByRole('heading', { name: 'Practice this article' })).closest('section')!;
    fireEvent.click(within(practice).getByRole('button', { name: /Lok Sabha/ }));
    fireEvent.click(await within(practice).findByRole('button', { name: 'Try again' }));
    expect(await within(practice).findByText(/Not quite\. The answer is A\./)).toBeTruthy();
    expect(saves()).toHaveLength(1);
  });

  it('shows a retryable error line when the check fails, and keeps the options usable', async () => {
    fake.routes = { ...fake.routes, '/practice/ca-check': () => { throw new Error('offline'); } };
    page();
    const practice = (await screen.findByRole('heading', { name: 'Practice this article' })).closest('section')!;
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
