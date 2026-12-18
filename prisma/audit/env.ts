// Imported first so .env.audit is in place before @prisma/client loads the root .env (variables already set are never overridden).
import path from 'node:path';
import { loadEnvFile, ROOT } from './lib';
loadEnvFile(path.join(ROOT, '.env.audit'));
