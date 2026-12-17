/** Settings that must not be left at development defaults when the API runs in production. Returns the problems found (empty means fine). */
export function productionProblems(settings: { NODE_ENV?: string; JWT_SECRET: string; WEB_ORIGINS?: string; WEB_ORIGIN?: string }): string[] {
  if (settings.NODE_ENV !== 'production') return [];
  const problems: string[] = [];
  if (settings.JWT_SECRET.length < 32) problems.push('JWT_SECRET must be at least 32 characters in production');
  if (/replace|change|example|secret123/i.test(settings.JWT_SECRET)) problems.push('JWT_SECRET still looks like a placeholder');
  const origins = (settings.WEB_ORIGINS ?? settings.WEB_ORIGIN ?? '').split(',').map((origin) => origin.trim()).filter(Boolean);
  if (!origins.length) problems.push('WEB_ORIGINS must list the website address in production');
  else if (origins.some((origin) => /localhost|127\.0\.0\.1/.test(origin) || !origin.startsWith('https://'))) problems.push('WEB_ORIGINS must be https website addresses in production (no localhost)');
  return problems;
}
