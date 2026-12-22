import { beforeEach, describe, expect, it, vi } from 'vitest';
import axe from 'axe-core';
import userEvent from '@testing-library/user-event';
import { screen, within } from '@testing-library/react';
import { fake, paged } from '../../test/fakeApi';
import { renderPage } from '../../test/renderPage';
import type { AuditEntry } from './auditModel';

vi.mock('../../lib/api', async (importActual) => { const actual = await importActual<typeof import('../../lib/api')>(); return { ...actual, ...(await import('../../test/fakeApi')).makeFakeApi(actual.ApiError) }; });
const { AuditLog } = await import('./AuditLog');

const entry = (n: number, over: Partial<AuditEntry> = {}): AuditEntry => ({ id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`, action: 'news.publish', entityType: 'news', entityId: `0b4e9d0e-1f5f-4a50-8f0d-7b1c9f9a${String(n).padStart(4, '0')}`, at: '2026-12-22T09:05:00.000Z', metadata: null, actor: { id: 'a1', name: 'Asha Editor' }, ...over });

describe('Audit log', () => {
  beforeEach(() => {
    fake.reset();
    fake.routes = {
      '/admin/audit-log': ({ query }: { query: URLSearchParams }) => {
        if (query.get('action') === 'pyq.create') return paged([entry(7, { action: 'pyq.create', entityType: 'pyq' })], { limit: 50, nextCursor: null });
        if (query.get('from') === '2090-01-01') return paged([], { limit: 50, nextCursor: null });
        return query.get('cursor') ? paged([entry(3, { action: 'news.update', metadata: { fields: ['summaryEn', 'headlineEn'] } })], { limit: 50, nextCursor: null })
          : paged([entry(1), entry(2, { action: 'student.view', entityType: 'user', metadata: { view: 'answers' } })], { limit: 2, nextCursor: 'next-page' });
      },
    };
  });

  it('lists who did what and when, in plain words and India time', async () => {
    renderPage(<AuditLog />);
    const table = await screen.findByRole('table', { name: 'Recorded admin actions' });
    expect(within(table).getByText('Published an article')).toBeTruthy();
    expect(within(table).getByText("Opened a student's answers")).toBeTruthy();
    expect(within(table).getAllByText('Asha Editor')).toHaveLength(2);
    expect(within(table).getAllByText('22 Dec 2026, 2:35 pm')).toHaveLength(2);
    expect(within(table).getAllByText('0b4e9d0e…')).toHaveLength(2); // ids are shortened
    expect(fake.calls[0]!.path).toBe('/admin/audit-log?limit=50');
  });

  it('says that history starts when the log was added, and that opening a student is recorded', async () => {
    renderPage(<AuditLog />);
    await screen.findByRole('table');
    expect(screen.getByText(/Changes made before this log was added were not recorded/)).toBeTruthy();
    expect(screen.getByText(/Opening a student's details is recorded too/)).toBeTruthy();
  });

  it('loads the next page with the cursor, without repeating entries, and shows the field names', async () => {
    const user = userEvent.setup(); renderPage(<AuditLog />);
    await screen.findByRole('table');
    expect(screen.getByRole('status').textContent).toMatch(/Showing 2 entries, newest first/);
    await user.click(screen.getByRole('button', { name: 'Show more' }));
    expect(await screen.findByText('Changed: headlineEn, summaryEn')).toBeTruthy();
    expect(fake.calls[fake.calls.length - 1]!.path).toBe('/admin/audit-log?limit=50&cursor=next-page');
    expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(4); // header + 3
  });

  it('filters by action and by date, and says plainly when nothing matches', async () => {
    const user = userEvent.setup(); renderPage(<AuditLog />);
    await screen.findByRole('table');
    await user.selectOptions(screen.getByLabelText('What happened'), 'pyq.create');
    expect(await screen.findByText('Created a PYQ', { selector: 'td' })).toBeTruthy();
    expect(fake.calls.some((call) => call.path === '/admin/audit-log?limit=50&action=pyq.create')).toBe(true);
    await user.selectOptions(screen.getByLabelText('What happened'), '');
    await user.type(screen.getByLabelText('From'), '2090-01-01');
    expect(await screen.findByText('No recorded changes match.')).toBeTruthy();
  });

  it('shows an error with Try again instead of an empty log', async () => {
    fake.routes['/admin/audit-log'] = () => { throw new Error('down'); };
    const user = userEvent.setup(); renderPage(<AuditLog />);
    expect(await screen.findByText('Could not load the audit log', {}, { timeout: 4000 })).toBeTruthy();
    fake.routes['/admin/audit-log'] = paged([entry(1)], { limit: 50, nextCursor: null });
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('table')).toBeTruthy();
  });

  it('has no accessibility violations', async () => {
    const { container } = renderPage(<AuditLog />);
    await screen.findByRole('table');
    const result = await axe.run(container, { rules: { 'color-contrast': { enabled: false } } });
    expect(result.violations.map((v) => v.id)).toEqual([]);
  });
});
