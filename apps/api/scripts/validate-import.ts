import { readFileSync } from 'node:fs';
import { importDocumentSchema } from '../src/modules/imports/format';

/** Checks an import file with the same rules the API applies (including the edition brief). Usage: pnpm --filter @affairz/api validate:import <file.json>... */
let failed = false;
for (const file of process.argv.slice(2)) {
  const parsed = importDocumentSchema.safeParse(JSON.parse(readFileSync(file, 'utf8')));
  if (parsed.success) {
    const doc = parsed.data;
    const questions = doc.kind === 'ARTICLE' ? doc.items.reduce((sum, item) => sum + (item.practiceQuestions?.length ?? 0), 0) : 0;
    console.log(`OK    ${file}: ${doc.items.length} items${doc.kind === 'ARTICLE' ? `, ${questions} practice questions${doc.edition ? `, edition ${doc.edition.date}` : ''}` : ''}`);
  } else {
    failed = true;
    console.log(`FAIL  ${file}`);
    for (const issue of parsed.error.issues.slice(0, 30)) console.log(`  ${issue.path.join('.')}: ${issue.message}`);
  }
}
process.exit(failed ? 1 : 0);
