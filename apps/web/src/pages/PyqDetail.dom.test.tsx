import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import { fake } from '../test/fakeApi';
import { renderPage } from '../test/renderPage';

/** B4.0 characterisation of the PYQ page's save control as it behaves today. */
vi.mock('../lib/api', async (importActual) => { const actual = await importActual<typeof import('../lib/api')>(); return { ...actual, ...(await import('../test/fakeApi')).makeFakeApi(actual.ApiError) }; });
vi.mock('../lib/sound', async (importActual) => ({ ...(await importActual<typeof import('../lib/sound')>()), playCorrect: vi.fn(), primeSound: vi.fn() }));
const { PyqDetail } = await import('./PyqDetail');

const pyq = { questionEn: 'Which article deals with the Governor?', format: 'SINGLE_CORRECT', options: [{ id: 'o1', label: 'A', textEn: 'Article 153' }, { id: 'o2', label: 'B', textEn: 'Article 74' }], paper: { year: 2021, paperName: 'GS Paper I', answerKeyKind: 'OFFICIAL', examination: { name: 'UPPCS' } } };
const page = () => renderPage(<Routes><Route path="/pyqs/:id" element={<PyqDetail />} /></Routes>, '/pyqs/p1');

describe('PyqDetail save control (characterisation)', () => {
  beforeEach(() => { fake.reset(); localStorage.clear(); fake.routes = { '/pyqs/p1': pyq, '/bookmarks': { news: [], pyqs: [] } }; });

  it('offers Save PYQ for an unsaved question and posts the save to the bookmarks endpoint', async () => {
    fake.routes = { ...fake.routes, '/bookmarks': (request: { init?: RequestInit }) => (request.init?.method === 'POST' ? { ok: true } : { news: [], pyqs: [] }) };
    page();
    fireEvent.click(await screen.findByRole('button', { name: 'Save PYQ' }));
    await waitFor(() => expect(fake.calls.some((call) => call.path === '/bookmarks' && call.init?.method === 'POST' && call.init.body === JSON.stringify({ type: 'pyq', id: 'p1' }))).toBe(true));
  });

  it('turns into Saved after the save succeeds', async () => {
    let saved = false;
    fake.routes = { ...fake.routes, '/bookmarks': (request: { init?: RequestInit }) => { if (request.init?.method === 'POST') { saved = true; return { ok: true }; } return { news: [], pyqs: saved ? [{ pyqQuestionId: 'p1' }] : [] }; } };
    page();
    fireEvent.click(await screen.findByRole('button', { name: 'Save PYQ' }));
    expect(await screen.findByRole('button', { name: 'Saved' })).toBeTruthy();
  });

  it('shows Saved for an already saved question and offers no way to unsave on this page', async () => {
    fake.routes = { ...fake.routes, '/bookmarks': { news: [], pyqs: [{ pyqQuestionId: 'p1' }] } };
    page();
    const button = await screen.findByRole('button', { name: 'Saved' });
    expect(screen.queryByRole('button', { name: 'Save PYQ' })).toBeNull();
    fireEvent.click(button);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(fake.calls.some((call) => call.init?.method === 'DELETE')).toBe(false);
  });

  it('does not show the answer or explanation before an answer', async () => {
    const { container } = page();
    await screen.findByRole('button', { name: 'Save PYQ' });
    expect(container.innerHTML).not.toMatch(/correctOptionId|correctLabel|explanationEn/);
  });
});
