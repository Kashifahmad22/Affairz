import { readdirSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Phase A6 guard. The old colour names (slate, red, amber, green, emerald) are being replaced by the semantic tokens
 * (muted, faint, ink, chip, line, edge, ok, bad, warn and their soft partners). Until the aliases are deleted this test
 * allows only the counts below and never more, so a file can get cleaner but no new legacy colour can appear.
 * Once the list is empty the aliases are removed from tailwind.config.js and tokens.css and this test becomes absolute.
 */
const LEGACY = /\b(?:[a-z0-9-]+:)*(?:text|bg|border|ring|divide|from|to|via|fill|stroke|outline|decoration|placeholder|accent|shadow|caret)-(?:slate|red|amber|green|emerald)-\d{2,3}\b|--c-(?:slate|red|amber|green|emerald)-\d+/g;

/** Files still holding legacy colours, with how many. Only ever lower these numbers, then delete the row. */
const ALLOWED: Record<string, number> = {
  'components/ActivityGrid.tsx': 3,
  'components/AnswerKeyNote.tsx': 3,
  'components/Field.tsx': 3,
  'components/LatestEditions.tsx': 1,
  'components/NewsBrowser.tsx': 18,
  'components/OptionButton.tsx': 4,
  'components/PyqAnswer.tsx': 5,
  'components/QuestionBody.tsx': 4,
  'components/SoundToggle.tsx': 1,
  'index.css': 4,
  'pages/Admin.tsx': 3,
  'pages/AdminNewsDesk.tsx': 8,
  'pages/AdminPyqDesk.tsx': 3,
  'pages/DailyEdition.tsx': 7,
  'pages/Dashboard.tsx': 9,
  'pages/EmptySection.tsx': 2,
  'pages/Login.tsx': 7,
  'pages/MappingDesk.tsx': 4,
  'pages/NewsDetail.tsx': 14,
  'pages/NewsFeed.tsx': 1,
  'pages/Patterns.tsx': 15,
  'pages/Practice.tsx': 16,
  'pages/Profile.tsx': 16,
  'pages/PyqDetail.tsx': 4,
  'pages/Pyqs.tsx': 6,
  'pages/Solve.tsx': 5,
  'pages/Study.tsx': 33,
  'pages/admin/EvaluationDesk.tsx': 8,
  'pages/admin/QuestionDraftsDesk.tsx': 10,
  'pages/admin/ReviewItem.tsx': 24,
  'pages/admin/ReviewQueue.tsx': 10,
  'pages/admin/SourcesDesk.tsx': 1,
  'pages/admin/StudentsDesk.tsx': 18,
  'shell/StudentShell.tsx': 2,
};

const root = fileURLToPath(new URL('..', import.meta.url));
function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.(ts|tsx|css)$/.test(name) && !/\.test\./.test(name) ? [path] : [];
  });
}
const found: Record<string, string[]> = {};
for (const path of sources(root)) {
  const rel = relative(root, path).split('\\').join('/');
  if (rel === 'styles/tokens.css') continue; // defines the aliases until they are deleted
  const hits = readFileSync(path, 'utf8').match(LEGACY);
  if (hits) found[rel] = hits;
}

describe('legacy colour names (A6)', () => {
  it('never appear in a file beyond its allowance', () => {
    const over = Object.entries(found).filter(([file, hits]) => hits.length > (ALLOWED[file] ?? 0)).map(([file, hits]) => `${file}: ${hits.length} found, ${ALLOWED[file] ?? 0} allowed (${[...new Set(hits)].join(', ')})`);
    expect(over).toEqual([]);
  });
  it('keeps the allow-list honest: a row that has reached its count or zero must be lowered or removed', () => {
    const stale = Object.entries(ALLOWED).filter(([file, n]) => (found[file]?.length ?? 0) < n).map(([file, n]) => `${file}: allowed ${n}, now ${found[file]?.length ?? 0}`);
    expect(stale).toEqual([]);
  });
});
