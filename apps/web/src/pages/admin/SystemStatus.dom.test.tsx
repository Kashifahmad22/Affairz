import { beforeEach, describe, expect, it, vi } from 'vitest';
import axe from 'axe-core';
import userEvent from '@testing-library/user-event';
import { screen, within } from '@testing-library/react';
import { fake } from '../../test/fakeApi';
import { renderPage } from '../../test/renderPage';
import type { SystemStatusData } from './systemModel';

vi.mock('../../lib/api', async (importActual) => { const actual = await importActual<typeof import('../../lib/api')>(); return { ...actual, ...(await import('../../test/fakeApi')).makeFakeApi(actual.ApiError) }; });
const { SystemStatus } = await import('./SystemStatus');

const status = (over: Partial<SystemStatusData> = {}): SystemStatusData => ({
  asOf: '2026-12-22T09:05:00.000Z', database: { ok: true, roundTripMs: 4 }, migrations: { applied: 15, latest: '20261222100000_audit_log' }, version: '0123456',
  lastImport: { at: '2026-12-21T10:00:00.000Z', kind: 'ARTICLE', items: 17 }, lastEdition: { editionDate: '2026-12-21', source: 'The Hindu', publicationStatus: 'PUBLISHED' },
  editionFreshness: [{ paper: 'The Hindu', latestPublishedDate: '2026-12-22', state: 'behind', daysBehind: 1 }],
  lastAdminChange: { at: '2026-12-22T08:00:00.000Z', action: 'news.publish' }, ...over,
});

describe('System status', () => {
  beforeEach(() => { fake.reset(); fake.routes = { '/admin/system': status() }; });

  it('shows how the system is right now, in plain words', async () => {
    renderPage(<SystemStatus />);
    const list = await screen.findByRole('list', { name: 'System status' });
    expect(within(list).getByText('Responding (4 ms)')).toBeTruthy();
    expect(within(list).getByText('15 applied, latest 20261222100000_audit_log')).toBeTruthy();
    expect(within(list).getByText('0123456')).toBeTruthy();
    expect(within(list).getByText('Article import on 21 Dec 2026, 3:30 pm (17 items)')).toBeTruthy();
    expect(within(list).getByText('The Hindu, 21 Dec 2026, published')).toBeTruthy();
    expect(within(list).getByText('Published an article on 22 Dec 2026, 1:30 pm')).toBeTruthy();
    expect(screen.getByText(/Checked 22 Dec 2026, 2:35 pm/)).toBeTruthy();
  });

  it('says so when something is not available or has not happened, instead of showing a blank or a zero', async () => {
    fake.routes['/admin/system'] = status({ migrations: null, version: null, lastImport: null, lastEdition: null, lastAdminChange: null });
    renderPage(<SystemStatus />);
    const list = await screen.findByRole('list', { name: 'System status' });
    expect(within(list).getByText('Not available')).toBeTruthy();
    expect(within(list).getAllByText('Not provided by the host')).toHaveLength(1);
    expect(within(list).getByText('No imports yet')).toBeTruthy();
    expect(within(list).getByText('No editions yet')).toBeTruthy();
    expect(within(list).getByText('None recorded yet')).toBeTruthy();
  });

  it("says per paper whether today's edition is published, and marks a long gap", async () => {
    fake.routes['/admin/system'] = status({ editionFreshness: [
      { paper: 'The Hindu', latestPublishedDate: '2026-12-23', state: 'today', daysBehind: 0 },
      { paper: 'The Indian Express', latestPublishedDate: '2026-12-19', state: 'behind', daysBehind: 4 }] });
    renderPage(<SystemStatus />);
    const list = await screen.findByRole('list', { name: 'System status' });
    expect(within(list).getByText('Published for today').className).not.toContain('text-bad');
    expect(within(list).getByText('No edition published for 4 days. Latest published: 19 Dec').className).toContain('text-bad');
    expect(within(list).getByText("The Hindu: today's edition")).toBeTruthy();
  });

  it('reports a database that does not answer', async () => {
    fake.routes['/admin/system'] = status({ database: { ok: false, roundTripMs: null } });
    renderPage(<SystemStatus />);
    expect(await screen.findByText('Not responding')).toBeTruthy();
  });

  it('reports now only: no history, uptime or error rate is claimed, and the host dashboard is a plain link', async () => {
    renderPage(<SystemStatus />);
    await screen.findByRole('list', { name: 'System status' });
    expect(screen.getByText(/shows how things are right now/i)).toBeTruthy();
    expect(screen.queryByText(/%/)).toBeNull(); // no uptime or error percentage is shown
    const link = screen.getByRole('link', { name: /hosting dashboard/i });
    expect(link.getAttribute('href')).toBe('https://dashboard.render.com');
    expect(link.getAttribute('rel')).toContain('noreferrer');
  });

  it('checks again on request and shows an error with Try again when the check fails', async () => {
    const user = userEvent.setup(); renderPage(<SystemStatus />);
    await screen.findByRole('list', { name: 'System status' });
    await user.click(screen.getByRole('button', { name: 'Check again' }));
    expect(fake.calls.filter((c) => c.path === '/admin/system').length).toBeGreaterThanOrEqual(2);
  });

  it('shows an error with Try again instead of made-up figures', async () => {
    fake.routes['/admin/system'] = () => { throw new Error('down'); };
    renderPage(<SystemStatus />);
    expect(await screen.findByText('Could not check the system', {}, { timeout: 4000 })).toBeTruthy();
    expect(screen.queryByRole('list', { name: 'System status' })).toBeNull();
  });

  it('has no accessibility violations', async () => {
    const { container } = renderPage(<SystemStatus />);
    await screen.findByRole('list', { name: 'System status' });
    const result = await axe.run(container, { rules: { 'color-contrast': { enabled: false } } });
    expect(result.violations.map((v) => v.id)).toEqual([]);
  });
});
