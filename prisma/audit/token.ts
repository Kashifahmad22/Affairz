/**
 * Prints a login token for ONE of the two dedicated audit accounts, for pasting into a secure secret form (never into chat or logs).
 *
 *   AUDIT_CONFIRM_REMOTE=<db host> pnpm exec tsx prisma/audit/token.ts admin|student
 *
 * It signs exactly as the API does (payload { id, role }, JWT_SECRET, JWT_EXPIRES_IN, same jsonwebtoken library), then checks the result with the same
 * verify call the API's auth middleware uses. Safety: only the fixed audit emails; refuses a database whose name does not contain "audit" or a remote host that
 * is not confirmed; refuses if the account's stored role differs from what the audit expects. Status goes to stderr; stdout carries only the token.
 * The signing secret and any password are never printed.
 */
import './env';
import { PrismaClient } from '@prisma/client';
import { createRequire } from 'node:module';
import path from 'node:path';
import { AUDIT_USERS, ROOT, assertSafeTarget } from './lib';

const jwt = createRequire(path.join(ROOT, 'apps/api/package.json'))('jsonwebtoken') as typeof import('jsonwebtoken');
const say = (message: string) => process.stderr.write(`${message}\n`);

async function main() {
  const key = process.argv[2];
  const spec = AUDIT_USERS.find((user) => user.key === key);
  if (!spec) throw new Error('Usage: token.ts admin|student');
  const databaseUrl = process.env.DATABASE_URL;
  const host = assertSafeTarget(databaseUrl);
  const dbName = new URL(databaseUrl!.replace(/^postgres(ql)?:/, 'http:')).pathname.slice(1);
  if (!/audit/i.test(dbName)) throw new Error(`Refusing: database "${dbName}" is not an audit database.`);
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 16) throw new Error('JWT_SECRET is missing or too short in this environment.');
  const expiresIn = (process.env.JWT_EXPIRES_IN ?? '7d') as import('jsonwebtoken').SignOptions['expiresIn'];

  const prisma = new PrismaClient({ datasourceUrl: databaseUrl });
  try {
    const user = await prisma.user.findFirst({ where: { email: { equals: spec.email, mode: 'insensitive' } }, select: { id: true, role: true, email: true } });
    if (!user) throw new Error(`Audit account ${spec.email} does not exist in ${dbName}. Run "pnpm audit:accounts" first.`);
    if (user.role !== spec.role) throw new Error(`Refusing: ${spec.email} has role ${user.role}, expected ${spec.role}.`);
    say(`database host ${host}, database ${dbName}`);
    say(`account ${user.email} found: id ${user.id}, role ${user.role}`);
    const token = jwt.sign({ id: user.id, role: user.role }, secret, { expiresIn });
    const decoded = jwt.verify(token, secret) as { id?: string; role?: string; exp?: number };
    if (decoded.id !== user.id || decoded.role !== spec.role) throw new Error('Self-check failed: token does not decode to the expected account.');
    say(`self-check passed (verified with the API's own verify call); expires ${new Date((decoded.exp ?? 0) * 1000).toISOString()}`);
    say('Token follows on the next line. Copy it privately, then clear the terminal.');
    process.stdout.write(`${token}\n`);
  } finally {
    await prisma.$disconnect();
  }
}
main().catch((error: Error) => { say(`token failed: ${error.message}`); process.exit(1); });
