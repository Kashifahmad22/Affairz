export type Issue = { path?: (string | number)[]; message: string };
/** Renders API validation issues as `items.3.answerLabel: message`, capped with a "+N more" line. */
export function formatIssues(issues: Issue[] | undefined, cap = 10): string[] {
  if (!issues?.length) return [];
  const lines = issues.slice(0, cap).map((issue) => `${issue.path?.length ? `${issue.path.join('.')}: ` : ''}${issue.message}`);
  if (issues.length > cap) lines.push(`+${issues.length - cap} more`);
  return lines;
}
