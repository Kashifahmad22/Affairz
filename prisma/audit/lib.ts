import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

export const ROOT = path.resolve(__dirname, '../..');
export const CREDENTIALS_FILE = path.join(ROOT, 'audit-credentials.local.md');
export const TAG = '[AUDIT TEST]';
export const SOURCE_PREFIX = 'AUDIT TEST - ';
export const PAPER_MARK = 'AUDIT TEST';

export const AUDIT_USERS = [
  { key: 'admin', email: 'affairz.audit.admin@gmail.com', name: 'Affairz Audit Administrator', role: 'ADMIN' as const },
  { key: 'student', email: 'affairz.audit.student@gmail.com', name: 'Affairz Audit Student', role: 'STUDENT' as const },
];

/** Loads a dotenv-style file into process.env without overriding variables that are already set. */
export function loadEnvFile(file: string): void {
  if (existsSync(file)) process.loadEnvFile(file);
}

/** Refuses to touch a database that is not on this machine unless AUDIT_CONFIRM_REMOTE names its host exactly. */
export function assertSafeTarget(databaseUrl: string | undefined): string {
  if (!databaseUrl) throw new Error('DATABASE_URL is not set. Load .env.audit (local audit database) or export the audit stack DATABASE_URL.');
  const url = new URL(databaseUrl.replace(/^postgres(ql)?:/, 'http:'));
  const host = url.hostname;
  const local = ['localhost', '127.0.0.1', '::1', '[::1]'].includes(host);
  if (local && !/audit/i.test(url.pathname)) throw new Error(`Refusing to write to local database "${url.pathname.slice(1)}": the audit scripts only touch a database whose name contains "audit" (see .env.audit).`);
  if (!local && process.env.AUDIT_CONFIRM_REMOTE !== host) {
    throw new Error(`Refusing to write to remote database host "${host}". Re-run with AUDIT_CONFIRM_REMOTE=${host} if this is the dedicated audit database, never the production one.`);
  }
  return host;
}

/** Reads the credentials the accounts step wrote (a gitignored local file). */
export function readCredentials(): Record<string, { email: string; password: string }> {
  if (!existsSync(CREDENTIALS_FILE)) throw new Error(`${CREDENTIALS_FILE} not found: run "pnpm audit:accounts" first.`);
  const text = readFileSync(CREDENTIALS_FILE, 'utf8');
  const out: Record<string, { email: string; password: string }> = {};
  for (const user of AUDIT_USERS) {
    const block = new RegExp(`<!-- ${user.key} -->[\\s\\S]*?email: (\\S+)[\\s\\S]*?password: (\\S+)`).exec(text);
    if (block) out[user.key] = { email: block[1]!, password: block[2]! };
  }
  return out;
}
