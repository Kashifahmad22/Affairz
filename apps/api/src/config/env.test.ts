import path from 'node:path';
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

const repositoryRoot = path.resolve(__dirname, '../../../../');
const apiRoot = path.join(repositoryRoot, 'apps', 'api');
const rootEnvPath = path.join(repositoryRoot, '.env');

describe('root environment loading', () => {
  it.skipIf(!existsSync(rootEnvPath))('loads the repository .env independent of the API working directory', () => {
    const { DATABASE_URL: _databaseUrl, JWT_SECRET: _jwtSecret, ...childEnv } = process.env;
    const envModule = path.join(apiRoot, 'src', 'config', 'env.ts');
    const result = spawnSync(process.execPath, ['-r', 'tsx/cjs', '-e', `process.chdir(${JSON.stringify(apiRoot)}); require(${JSON.stringify(envModule)})`], {
      cwd: repositoryRoot,
      env: childEnv,
      encoding: 'utf8',
      timeout: 15000,
    });

    expect(result.status).toBe(0);
    expect(result.error).toBeUndefined();
  });
});
