import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { fake } from '../test/fakeApi';

vi.mock('./api', async (importActual) => { const actual = await importActual<typeof import('./api')>(); return { ...actual, ...(await import('../test/fakeApi')).makeFakeApi(actual.ApiError) }; });
const { ApiError } = await import('./api');
const { BOOKMARKS_KEY, useBookmarks } = await import('./useBookmarks');

const A = '3f2b8a52-1c9e-4d57-9b9b-0a3f1c2d4e5f'; const B = '4a2b8a52-1c9e-4d57-9b9b-0a3f1c2d4e5f';
let client: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
const lists = { news: [{ currentAffairId: A, currentAffair: { id: A, headlineEn: 'Rail' } }], pyqs: [{ pyqQuestionId: B, pyqQuestion: { id: B, questionEn: 'Q' } }] };
const methods = () => fake.calls.map((c) => `${c.init?.method ?? 'GET'} ${c.path}`);
beforeEach(() => { fake.reset(); client = new QueryClient({ defaultOptions: { queries: { retry: false } } }); fake.routes = { '/bookmarks': lists }; });

describe('useBookmarks', () => {
  it('keeps the shared cache key and the raw API result shape that Profile also reads', async () => {
    expect(BOOKMARKS_KEY).toEqual(['bookmarks']);
    const { result } = renderHook(() => useBookmarks(), { wrapper }); await waitFor(() => expect(result.current.query.isSuccess).toBe(true));
    expect(client.getQueryData(['bookmarks'])).toEqual({ success: true, data: lists });
  });
  it('lists and tells saved from unsaved, by type', async () => {
    const { result } = renderHook(() => useBookmarks(), { wrapper }); await waitFor(() => expect(result.current.news).toHaveLength(1));
    expect(result.current.isSaved('news', A)).toBe(true); expect(result.current.isSaved('news', B)).toBe(false);
    expect(result.current.isSaved('pyq', B)).toBe(true); expect(result.current.isSaved('pyq', undefined)).toBe(false);
  });
  it('does not fetch when disabled', () => { renderHook(() => useBookmarks(false), { wrapper }); expect(fake.calls).toEqual([]); });
  it('saves with the existing request body and refreshes the list', async () => {
    const { result } = renderHook(() => useBookmarks(), { wrapper }); await waitFor(() => expect(result.current.query.isSuccess).toBe(true));
    fake.routes['/bookmarks'] = (r: { init?: RequestInit }) => (r.init?.method === 'POST' ? { ok: true } : { news: [], pyqs: [] });
    await act(async () => { await result.current.save.mutateAsync({ type: 'pyq', id: A }); });
    expect(fake.calls.find((c) => c.init?.method === 'POST')!.init!.body).toBe(JSON.stringify({ type: 'pyq', id: A }));
    await waitFor(() => expect(methods().filter((m) => m === 'GET /bookmarks').length).toBe(2));
  });
  it('removes with DELETE /bookmarks/:type/:id and refreshes', async () => {
    fake.routes['/bookmarks/news/' + A] = { ok: true };
    const { result } = renderHook(() => useBookmarks(), { wrapper }); await waitFor(() => expect(result.current.query.isSuccess).toBe(true));
    await act(async () => { await result.current.unsave.mutateAsync({ type: 'news', id: A }); });
    expect(methods()).toContain(`DELETE /bookmarks/news/${A}`);
    await waitFor(() => expect(methods().filter((m) => m === 'GET /bookmarks').length).toBe(2));
  });
  it('counts a 409 on save and a 404 on remove as done, but surfaces other errors', async () => {
    fake.routes['/bookmarks'] = (r: { init?: RequestInit }) => { if (r.init?.method === 'POST') throw new ApiError('dup', undefined, 409); return lists; };
    fake.routes['/bookmarks/news/' + A] = () => { throw new ApiError('gone', undefined, 404); };
    fake.routes['/bookmarks/pyq/' + B] = () => { throw new ApiError('boom', undefined, 500); };
    const { result } = renderHook(() => useBookmarks(), { wrapper }); await waitFor(() => expect(result.current.query.isSuccess).toBe(true));
    await act(async () => { await result.current.save.mutateAsync({ type: 'news', id: A }); });
    expect(result.current.save.isError).toBe(false);
    await act(async () => { await result.current.unsave.mutateAsync({ type: 'news', id: A }); });
    expect(result.current.unsave.isError).toBe(false);
    await act(async () => { await result.current.unsave.mutateAsync({ type: 'pyq', id: B }).catch(() => undefined); });
    await waitFor(() => expect(result.current.unsave.isError).toBe(true));
  });
  it('toggle saves an unsaved item and removes a saved one', async () => {
    fake.routes['/bookmarks/news/' + A] = { ok: true };
    const { result } = renderHook(() => useBookmarks(), { wrapper }); await waitFor(() => expect(result.current.query.isSuccess).toBe(true));
    act(() => result.current.toggle('news', A)); await waitFor(() => expect(methods()).toContain(`DELETE /bookmarks/news/${A}`));
    act(() => result.current.toggle('pyq', A)); await waitFor(() => expect(fake.calls.some((c) => c.init?.method === 'POST')).toBe(true));
  });
});
