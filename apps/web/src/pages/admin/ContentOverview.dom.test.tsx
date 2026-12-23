import { beforeEach, describe, expect, it, vi } from 'vitest';
import axe from 'axe-core';
import userEvent from '@testing-library/user-event';
import { screen, within } from '@testing-library/react';
import { fake, paged } from '../../test/fakeApi';
import { renderPage } from '../../test/renderPage';
import type { Content } from './contentModel';

vi.mock('../../lib/api', async (importActual) => { const actual = await importActual<typeof import('../../lib/api')>(); return { ...actual, ...(await import('../../test/fakeApi')).makeFakeApi(actual.ApiError) }; });
const { ContentOverview } = await import('./ContentOverview');

const counts = (n: number) => ({ total: n, draft: 1, inReview: 2, published: n - 4, archived: 1 });
const data = (over: Partial<Content> = {}): Content => ({
  asOf: '2026-12-22T10:30:00.000Z', today: '2026-12-22', timeZone: 'Asia/Kolkata',
  coverage: [
    { subject: 'Geography', topics: 4, topicsWithoutPyq: 3, livePyqs: 2, livePracticeQuestions: 0, liveArticles: 1 },
    { subject: 'Indian Polity', topics: 6, topicsWithoutPyq: 0, livePyqs: 40, livePracticeQuestions: 12, liveArticles: 9 },
    { subject: 'Not tagged to a subject', topics: 0, topicsWithoutPyq: 0, livePyqs: 5, livePracticeQuestions: 0, liveArticles: 0 },
  ],
  mapping: { liveArticles: 20, articlesWithoutLink: 6, livePyqs: 47, pyqsWithoutLink: 30 },
  sourceMix: { liveArticles: 20, aiDrafted: 8, bySource: [{ name: 'The Hindu', n: 12 }, { name: 'Other (2 more)', n: 3 }], byKind: [{ name: 'NEWS', n: 15 }, { name: 'EDITORIAL', n: 5 }] },
  funnel: { articles: counts(30), pyqs: counts(60) },
  drafts: { staleAfterDays: 14, aiArticles: { total: 5, waitingAWhile: 2 }, aiQuestions: { total: 9, waitingAWhile: 4 } },
  topSaved: { articles: [{ headline: 'Budget highlights', saves: 7 }, { headline: 'Monsoon update', saves: 1 }], pyqs: [{ year: 2023, paperName: 'Paper I', questionNumber: 7, snippet: 'Which of the following is correct?', saves: 3 }] },
  mappingQuality: { latestRuns: [{ kind: 'LINKING', method: 'keyword', ranAt: '2026-12-20T08:00:00.000Z', metrics: [{ key: 'recall_at_5', value: 0.62 }] }], judgments: { high: 10, medium: 5, low: 2, notRelated: 3, total: 20 } },
  definitions: { coverage: 'Coverage text.', mapping: 'Mapping text.', sourceMix: 'Mix text.', funnel: 'Funnel text.', drafts: 'Drafts text.', topSaved: 'Saved text.', mappingQuality: 'Quality text.' },
  notCollected: [{ key: 'reads', label: 'Article reads', needs: 'Usage events.' }],
  ...over,
});

describe('ContentOverview', () => {
  beforeEach(() => { fake.reset(); fake.routes = { '/admin/insights/content': data(), '/admin/insights/questions': paged({ kind: 'pyq', sort: 'missed', total: 0, rows: [] }, { limit: 50, nextCursor: null }) }; });

  it('lists every subject with its counts, including a subject with almost nothing', async () => {
    renderPage(<ContentOverview />);
    const table = await screen.findByRole('table', { name: /Published questions and articles by subject/ });
    const geography = within(table).getByRole('row', { name: /Geography/ });
    expect(geography.textContent).toContain('3'); // topics with no question
    const polity = within(table).getByRole('row', { name: /Indian Polity/ });
    expect(polity.textContent).toContain('40');
    expect(within(table).getByRole('row', { name: /Not tagged to a subject/ })).toBeTruthy();
    expect(fake.calls[0]!.path).toBe('/admin/insights/content');
  });

  it('shows links as "x of y" and the AI share, with the source folded line', async () => {
    renderPage(<ContentOverview />);
    expect(await screen.findByText('6 of 20')).toBeTruthy();
    expect(screen.getByText('30 of 47')).toBeTruthy();
    expect(screen.getByText(/of 20 drafted with AI help/)).toBeTruthy();
    expect(screen.getByText('Other (2 more)')).toBeTruthy();
    expect(screen.getByText('News')).toBeTruthy();
  });

  it('shows what waits for an editor and says how old "a while" is', async () => {
    renderPage(<ContentOverview />);
    const drafts = await screen.findByRole('region', { name: 'AI drafts waiting' });
    expect(within(drafts).getAllByText(/added over 14 days ago/)).toHaveLength(2);
    const articles = screen.getByRole('region', { name: 'Articles by status' });
    expect(within(articles).getByText('Draft')).toBeTruthy();
  });

  it('shows saved items as "saved n times", with a question named by year and paper', async () => {
    renderPage(<ContentOverview />);
    expect(await screen.findByText(/Budget highlights/)).toBeTruthy();
    expect(screen.getByText('saved 7 times')).toBeTruthy();
    expect(screen.getByText('saved 1 time')).toBeTruthy();
    expect(screen.getByText('2023, Paper I, question 7')).toBeTruthy();
    expect(screen.getByText('Which of the following is correct?')).toBeTruthy();
  });

  it("repeats the Evaluation desk's numbers and lists what is not collected", async () => {
    renderPage(<ContentOverview />);
    const quality = await screen.findByRole('region', { name: /Mapping quality/ });
    expect(within(quality).getByText('recall at 5')).toBeTruthy();
    expect(within(quality).getByText('0.62')).toBeTruthy();
    expect(screen.getByText(/Article reads\./)).toBeTruthy();
  });

  it('says so when there is nothing yet', async () => {
    fake.routes['/admin/insights/content'] = data({ coverage: [], topSaved: { articles: [], pyqs: [] }, mappingQuality: { latestRuns: [], judgments: { high: 0, medium: 0, low: 0, notRelated: 0, total: 0 } }, mapping: { liveArticles: 0, articlesWithoutLink: 0, livePyqs: 0, pyqsWithoutLink: 0 } });
    renderPage(<ContentOverview />);
    expect(await screen.findByText('No subjects yet.')).toBeTruthy();
    expect(screen.getByText('No saved articles yet.')).toBeTruthy();
    expect(screen.getByText('No saved questions yet.')).toBeTruthy();
    expect(screen.getByText('No evaluation run has been recorded yet.')).toBeTruthy();
    expect(screen.getAllByText('none yet')).toHaveLength(2);
  });

  it('shows an error with a way to try again', async () => {
    fake.routes = {}; const user = userEvent.setup(); renderPage(<ContentOverview />);
    expect(await screen.findByRole('alert', {}, { timeout: 4000 })).toBeTruthy();
    fake.routes = { '/admin/insights/content': data() };
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { name: 'What students can see, by subject' })).toBeTruthy();
  });

  it('has no serious accessibility violations', async () => {
    const { container } = renderPage(<ContentOverview />);
    await screen.findByRole('heading', { name: 'What students can see, by subject' });
    const result = await axe.run(container, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } });
    expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
  });
});
