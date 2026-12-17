import path from 'node:path';
import dotenv from 'dotenv';
import { z } from 'zod';
import { productionProblems } from './production';

export const rootEnvPath = path.resolve(__dirname, '../../../../.env');
dotenv.config({ path: rootEnvPath });

const schema = z.object({
  DATABASE_URL: z.string().min(1),
  API_PORT: z.coerce.number().default(4000),
  PORT: z.coerce.number().optional(),
  NODE_ENV: z.string().optional(),
  WEB_ORIGIN: z.string().optional(),
  WEB_ORIGINS: z.string().optional(),
  JWT_SECRET: z.string().min(16),
  JWT_EXPIRES_IN: z.string().default('7d'),
});

const parsed = schema.parse(process.env);
const problems = productionProblems(parsed);
if (problems.length) throw new Error(`Unsafe production configuration: ${problems.join('; ')}`);
export const env = {
  ...parsed,
  API_PORT: parsed.PORT ?? parsed.API_PORT,
  webOrigins: (parsed.WEB_ORIGINS ?? parsed.WEB_ORIGIN ?? 'http://localhost:5173,http://127.0.0.1:5173')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
};
