import { beforeEach, describe, expect, it, vi } from 'vitest';
import axe from 'axe-core';
import userEvent from '@testing-library/user-event';
import { screen, within } from '@testing-library/react';
import { fake } from '../../test/fakeApi';
import { renderPage } from '../../test/renderPage';
import type { Overview as OverviewData } from './overviewModel';

vi.mock('../../lib/api', async (importActual) => { const actual = await importActual<typeof import('../../lib/api')>(); return { ...actual, ...(await import('../../test/fakeApi')).makeFakeApi(actual.ApiError) }; });
vi.mock('./LearningInsights', () => ({ LearningInsights: () => null })); // covered by its own test
const { Overview } = await import('./Overview');

const status = (n: number) => ({ total: n + 4, draft: 1, inReview: 2, published: n, archived: 1 });
const days = (n: number) => Array.from({ length: n }, (_, i) => new Date(Date.UTC(2026, 11, 22) - (n - 1 - i) * 86_400_000).toISOString().slice(0, 10));
const data = (window = 30, over: Partial<OverviewData> = {}): OverviewData => ({
  asOf: '2026-12-22T10:30:00.000Z', today: '2026-12-22', timeZone: 'Asia/Kolkata', weekStartsOn: 'Monday', windowDays: window,
  registrations: { totalStudents: 120, inWindow: 14, daily: days(window).map((date, i) => ({ date, count: i % 3 })) },
  answeringActive: { yesterday: 9, last7Days: 31, last30Days: 77 },
  answers: { inWindow: 512, daily: days(window).map((date, i) => ({ date, pyq: i % 4, currentAffairs: i % 2 })) },
  pipeline: { articles: status(40), pyqs: status(300), aiQuestionDrafts: 6 },
  reviewQueue: { pendingItems: 12, oldestBatchWithPending: { addedAt: '2026-12-19T05:00:00.000Z', fileName: 'batch.json', itemCount: 30 } },
  lastImport: { addedAt: '2026-12-21T05:00:00.000Z', fileName: 'latest.json', itemCount: 15, kind: 'ARTICLE' },
  editions: [{ paper: 'The Hindu', latestEditionDate: '2026-12-21', publicationStatus: 'PUBLISHED' }],
  editionFreshness: [{ paper: 'The Hindu', latestPublishedDate: '2026-12-21', state: 'behind', daysBehind: 1 }],
  bookmarks: { savedInWindow: 8 },
  definitions: { registeredStudents: 'Accounts with the student role.', registrations: 'Accounts created each day.', answeringActive: 'Students who saved at least one answer. Not "active users".', answers: 'Answers saved.', articles: 'Articles by status.', pyqs: 'PYQs by status.', aiQuestionDrafts: 'Drafts.', reviewQueue: 'Waiting items.', lastImport: 'Latest file.', editions: 'Latest editions.', bookmarks: 'Saved items.' },
  notCollected: [{ key: 'reads', label: 'Article reads', needs: 'Usage events (Phase D).' }, { key: 'sessions', label: 'Session length', needs: 'Phase D.' }],
  ...over,
});

describe('admin Overview', () => {
  beforeEach(() => { fake.reset(); fake.routes = { '/admin/insights/overview': ({ query }: { query: URLSearchParams }) => data(Number(query.get('window'))) }; });

  it('asks for 30 days first and shows each figure with its definition', async () => {
    renderPage(<Overview />);
    expect(await screen.findByRole('heading', { name: 'Student accounts' })).toBeTruthy();
    expect(fake.calls[0]!.path).toBe('/admin/insights/overview?window=30');
    const answered = screen.getByRole('region', { name: 'Students who answered' });
    expect(within(answered).getByText('77')).toBeTruthy(); expect(within(answered).getByText('Last 30 days')).toBeTruthy();
    expect(screen.getAllByText('How this is counted')).toHaveLength(8);
    expect(screen.getByText(/Not "active users"/)).toBeTruthy();
    expect(screen.getByText(/India time/)).toBeTruthy();
  });

  it('says a stale value is a count by calendar day, in plain words (oldest batch, last import, editions)', async () => {
    renderPage(<Overview />);
    expect(await screen.findByText(/Oldest batch: batch.json, added 3 days ago/)).toBeTruthy();
    expect(screen.getAllByText(/The Hindu/).length).toBeGreaterThan(0);
    expect(screen.getByText(/21 Dec, yesterday · Published/)).toBeTruthy();
  });

  it('says in words, per paper, whether today\'s edition is published, and marks only a long gap or nothing published', async () => {
    fake.routes['/admin/insights/overview'] = data(30, { editionFreshness: [
      { paper: 'The Hindu', latestPublishedDate: '2026-12-23', state: 'today', daysBehind: 0 },
      { paper: 'The Indian Express', latestPublishedDate: '2026-12-20', state: 'behind', daysBehind: 3 },
      { paper: 'The Tribune', latestPublishedDate: null, state: 'none', daysBehind: null }] });
    renderPage(<Overview />);
    const list = await screen.findByRole('list', { name: 'Published for today' });
    expect(within(list).getByText('Published for today').closest('li')?.className).not.toContain('text-bad');
    expect(within(list).getByText(/No edition published for 3 days. Latest published: 20 Dec/).closest('li')?.className).toContain('text-bad');
    expect(within(list).getByText('No edition has been published yet').closest('li')?.className).toContain('text-bad');
  });

  it('does not alarm for a single day behind', async () => {
    renderPage(<Overview />);
    const list = await screen.findByRole('list', { name: 'Published for today' });
    expect(within(list).getByText(/Today's edition is not published yet. Latest published: 21 Dec/).closest('li')?.className).not.toContain('text-bad');
  });

  it('changes the period with a labelled radio group and asks the API again', async () => {
    const user = userEvent.setup(); renderPage(<Overview />);
    await screen.findByRole('heading', { name: 'Student accounts' });
    const group = screen.getByRole('group', { name: 'Period for the daily figures' });
    expect((within(group).getByRole('radio', { name: 'Last 30 days' }) as HTMLInputElement).checked).toBe(true);
    await user.click(within(group).getByRole('radio', { name: 'Last 90 days' }));
    await screen.findByText(/Created in the last 90 days/);
    expect(fake.calls[fake.calls.length - 1]!.path).toBe('/admin/insights/overview?window=90');
  });

  it('gives every chart a text summary and the same numbers as a table', async () => {
    renderPage(<Overview />);
    await screen.findByRole('heading', { name: 'Student accounts' });
    const image = screen.getByRole('img', { name: /Answers saved per day: \d+ in total\. Busiest day/ });
    expect(image).toBeTruthy();
    expect(screen.getAllByText('Show as table')).toHaveLength(2);
    expect(screen.getAllByRole('columnheader', { name: 'Current-affairs practice' }).length).toBe(1);
  });

  it('lists what is not collected without any number next to it', async () => {
    renderPage(<Overview />);
    const box = await screen.findByRole('region', { name: 'Not collected yet' });
    expect(within(box).getByText(/Article reads/)).toBeTruthy();
    expect(within(box).getAllByRole('listitem')).toHaveLength(2);
    expect(box.textContent).not.toMatch(/\d/);
  });

  it('says so when nothing was recorded, rather than drawing an empty chart without a word', async () => {
    fake.routes['/admin/insights/overview'] = data(30, { answers: { inWindow: 0, daily: days(30).map((date) => ({ date, pyq: 0, currentAffairs: 0 })) } });
    renderPage(<Overview />);
    await screen.findByRole('heading', { name: 'Student accounts' });
    expect(screen.getByRole('img', { name: 'Answers saved per day: none in this period.' })).toBeTruthy();
    expect(screen.getByText('Nothing was recorded in this period.')).toBeTruthy();
  });

  it('shows empty states for no import, no queue and no editions', async () => {
    fake.routes['/admin/insights/overview'] = data(30, { lastImport: null, editions: [], reviewQueue: { pendingItems: 0, oldestBatchWithPending: null } });
    renderPage(<Overview />);
    expect(await screen.findByText('Nothing has been imported yet.')).toBeTruthy();
    expect(screen.getByText('No daily edition has been added yet.')).toBeTruthy();
    expect(screen.getByText('No import is waiting.')).toBeTruthy();
  });

  it('shows an error with a way to try again, and never invents numbers', async () => {
    fake.routes = {}; const user = userEvent.setup(); renderPage(<Overview />);
    expect(await screen.findByRole('alert', {}, { timeout: 4000 })).toBeTruthy(); // one automatic retry first
    expect(screen.getByText('Could not load the overview')).toBeTruthy();
    expect(screen.queryByText('How this is counted')).toBeNull();
    fake.routes = { '/admin/insights/overview': data(30) };
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { name: 'Student accounts' })).toBeTruthy();
  });

  it('has no serious accessibility violations', async () => {
    const { container } = renderPage(<Overview />);
    await screen.findByRole('heading', { name: 'Student accounts' });
    const result = await axe.run(container, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } });
    expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
  });
});
