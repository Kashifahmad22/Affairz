const base = import.meta.env.VITE_API_URL ?? 'http://localhost:4000/api/v1';
export type ApiResult<T> = { success: boolean; data: T; meta?: { page: number; pageSize: number; total: number; totalPages: number } };
export async function apiRequest<T>(path: string, init?: RequestInit): Promise<ApiResult<T>> { const token = localStorage.getItem('affairz_token'); const response = await fetch(`${base}${path}`, { ...init, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...init?.headers } }); const body = await response.json().catch(() => ({})); if (!response.ok) throw new Error(body.error?.message ?? 'Request failed'); return body; }
export async function getJson<T>(path: string): Promise<T> { return (await apiRequest<T>(path)).data; }
