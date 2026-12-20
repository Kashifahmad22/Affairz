// A small stand-in for the API client in page tests. Pages call `getJson` / `apiRequest`; tests set `fake.routes` by path
// (the part before "?"), so no network is used and every request a page makes is recorded in `fake.calls`.
import type { ApiError as ApiErrorClass } from '../lib/api';

type Handler = unknown | ((request: { path: string; query: URLSearchParams; init?: RequestInit }) => unknown);
export const fake = {
  routes: {} as Record<string, Handler>,
  calls: [] as { path: string; init?: RequestInit }[],
  reset() { this.routes = {}; this.calls = []; },
};

/** Built from the real ApiError class, passed in by the `vi.mock` factory (importing it here would loop back into the mock). */
export function makeFakeApi(ApiError: typeof ApiErrorClass) {
async function respond(path: string, init?: RequestInit) {
  fake.calls.push({ path, init });
  const [bare = '', search = ''] = path.split('?');
  const handler = fake.routes[bare];
  if (handler === undefined) throw new ApiError(`No fake route for ${bare}`, undefined, 404);
  const data = typeof handler === 'function' ? await (handler as (request: { path: string; query: URLSearchParams; init?: RequestInit }) => unknown)({ path: bare, query: new URLSearchParams(search), init }) : handler;
  return { success: true, data };
}

return {
  apiRequest: async (path: string, init?: RequestInit) => respond(path, init),
  getJson: async (path: string) => (await respond(path)).data,
};
}
