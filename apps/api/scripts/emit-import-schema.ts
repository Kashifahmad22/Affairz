import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { importJsonSchema } from '../src/modules/imports/format';

const schema = importJsonSchema();
const target = join(__dirname, '../../../docs/import-format-v1.schema.json');
writeFileSync(target, `${JSON.stringify(schema, null, 2)}\n`);
console.log(`Wrote ${target}`);
