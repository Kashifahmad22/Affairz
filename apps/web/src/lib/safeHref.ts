export function safeHref(url?: string | null): string | undefined {
  if (!url) return undefined;
  try { const parsed = new URL(url); return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? url : undefined; } catch { return undefined; }
}
